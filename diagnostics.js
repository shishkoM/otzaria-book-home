(() => {
  'use strict';

  // Opt-in, in-memory diagnostics. Only names of operations, aggregate counts,
  // byte lengths and durations are retained. No query, book text, URL, storage
  // value, exception text or caller payload is included in a snapshot.
  const MAX_METRICS = 80;
  const MAX_SAMPLES = 256;
  let enabled = false;
  let startedAt = 0;
  let counters = Object.create(null);
  let gauges = Object.create(null);
  let timings = Object.create(null);
  let sdk = Object.create(null);
  let sdkAttachment = null;
  let storageAttachment = null;
  let performanceObservers = [];

  function safeName(value) {
    const name = String(value ?? '');
    return /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/.test(name) ? name : 'other';
  }

  function slot(collection, name, initial) {
    name = safeName(name);
    if (!Object.hasOwn(collection, name) && Object.keys(collection).length >= MAX_METRICS) name = 'other';
    if (!Object.hasOwn(collection, name)) collection[name] = initial();
    return name;
  }

  function count(name, amount = 1) {
    if (!enabled || !Number.isFinite(amount)) return;
    name = slot(counters, name, () => 0);
    counters[name] += amount;
  }

  function gauge(name, value) {
    if (!enabled || !Number.isFinite(value)) return;
    name = slot(gauges, name, () => 0);
    gauges[name] = value;
  }

  function sample(name, duration) {
    if (!enabled || !Number.isFinite(duration) || duration < 0) return;
    name = slot(timings, name, () => ({ count: 0, total: 0, max: 0, recent: [] }));
    const entry = timings[name];
    entry.count += 1;
    entry.total += duration;
    entry.max = Math.max(entry.max, duration);
    if (entry.recent.length === MAX_SAMPLES) entry.recent.shift();
    entry.recent.push(duration);
  }

  function byteLength(value) {
    try {
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      return text === undefined ? 0 : new TextEncoder().encode(text).byteLength;
    } catch {
      count('measurement.bytesUnavailable');
      return 0;
    }
  }

  function sdkMetric(method) {
    const key = slot(sdk, method, () => ({ calls: 0, requestBytes: 0, responseBytes: 0, chunks: 0, errors: 0, cancellations: 0 }));
    return { key, entry: sdk[key] };
  }

  function attachSdk() {
    if (!enabled || typeof window.Otzaria?.call !== 'function') return;
    const target = window.Otzaria;
    if (sdkAttachment?.target === target && target.call === sdkAttachment.wrapped) return;
    detachSdk();
    const original = target.call;
    const wrapped = function (method, payload, ...rest) {
      if (!enabled) return Reflect.apply(original, this, [method, payload, ...rest]);
      const { key, entry } = sdkMetric(method);
      const began = performance.now();
      entry.calls += 1;
      entry.requestBytes += byteLength(payload);
      let response;
      try {
        response = Reflect.apply(original, this, [method, payload, ...rest]);
      } catch (error) {
        entry.errors += 1;
        throw error;
      }
      if (response && typeof response[Symbol.asyncIterator] === 'function') {
        return {
          [Symbol.asyncIterator]() {
            const iterator = response[Symbol.asyncIterator]();
            let first = true;
            return {
              [Symbol.asyncIterator]() { return this; },
              async next(...args) {
                try {
                  const step = await iterator.next(...args);
                  if (enabled) {
                    if (first) { first = false; sample(`sdk.${key}.first`, performance.now() - began); }
                    if (!step.done) {
                      entry.chunks += 1;
                      entry.responseBytes += byteLength(step.value);
                    }
                  }
                  return step;
                } catch (error) {
                  if (enabled) entry.errors += 1;
                  throw error;
                }
              },
              return(value) {
                if (enabled) entry.cancellations += 1;
                return typeof iterator.return === 'function' ? iterator.return(value) : Promise.resolve({ done: true, value });
              },
              throw(error) {
                return typeof iterator.throw === 'function' ? iterator.throw(error) : Promise.reject(error);
              }
            };
          }
        };
      }
      if (response && typeof response.then === 'function') {
        return response.then((value) => {
          if (enabled) {
            entry.responseBytes += byteLength(value);
            sample(`sdk.${key}`, performance.now() - began);
          }
          return value;
        }, (error) => {
          if (enabled) entry.errors += 1;
          throw error;
        });
      }
      entry.responseBytes += byteLength(response);
      sample(`sdk.${key}`, performance.now() - began);
      return response;
    };
    try {
      target.call = wrapped;
      if (target.call === wrapped) sdkAttachment = { target, original, wrapped };
      else count('measurement.sdkUnavailable');
    } catch { count('measurement.sdkUnavailable'); }
  }

  function detachSdk() {
    if (!sdkAttachment) return;
    const { target, original, wrapped } = sdkAttachment;
    if (target.call === wrapped) {
      try { target.call = original; } catch { /* host owns this property */ }
    }
    sdkAttachment = null;
  }

  function attachStorage() {
    if (typeof Storage === 'undefined' || storageAttachment) return;
    const proto = Storage.prototype;
    const original = proto.setItem;
    const wrapped = function (key, value) {
      if (!enabled) return Reflect.apply(original, this, [key, value]);
      // Storage keys are intentionally not recorded, either.
      let kind = 'storage';
      try { kind = this === window.sessionStorage ? 'sessionStorage' : 'localStorage'; } catch { /* opaque origin */ }
      count(`${kind}.writeAttempts`);
      try {
        const result = Reflect.apply(original, this, [key, value]);
        count(`${kind}.writes`);
        count(`${kind}.writtenBytes`, byteLength(String(value)));
        return result;
      } catch (error) {
        count(`${kind}.errors`);
        throw error;
      }
    };
    try {
      proto.setItem = wrapped;
      if (proto.setItem === wrapped) storageAttachment = { proto, original, wrapped };
    } catch { count('measurement.storageUnavailable'); }
  }

  function attachPerformance() {
    if (typeof PerformanceObserver !== 'function') return;
    for (const entryType of ['longtask', 'resource', 'event']) {
      if (!PerformanceObserver.supportedEntryTypes?.includes(entryType)) continue;
      try {
        const observer = new PerformanceObserver((list) => {
          if (!enabled) return;
          for (const entry of list.getEntries()) {
            if (entryType === 'longtask') sample('longtask', entry.duration);
            if (entryType === 'event') sample('input.event', entry.duration);
            if (entryType === 'resource') {
              count('resource.entries');
              count('resource.transferBytes', entry.transferSize || 0);
              count('resource.encodedBodyBytes', entry.encodedBodySize || 0);
            }
          }
        });
        observer.observe(entryType === 'event' ? { type: entryType, durationThreshold: 16 } : { type: entryType });
        performanceObservers.push(observer);
      } catch { count('measurement.performanceUnavailable'); }
    }
  }

  function reset() {
    startedAt = performance.now();
    counters = Object.create(null);
    gauges = Object.create(null);
    timings = Object.create(null);
    sdk = Object.create(null);
  }

  function enable() {
    if (enabled) return;
    reset();
    enabled = true;
    attachSdk();
    attachStorage();
    attachPerformance();
  }

  function disable() {
    enabled = false;
    detachSdk();
    if (storageAttachment) {
      const { proto, original, wrapped } = storageAttachment;
      if (proto.setItem === wrapped) proto.setItem = original;
      storageAttachment = null;
    }
    for (const observer of performanceObservers) observer.disconnect();
    performanceObservers = [];
  }

  function snapshot() {
    const distributions = Object.create(null);
    for (const [name, entry] of Object.entries(timings)) {
      const sorted = [...entry.recent].sort((a, b) => a - b);
      const percentile = (fraction) => sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? 0;
      distributions[name] = {
        count: entry.count, recentSamples: sorted.length,
        meanMs: entry.count ? entry.total / entry.count : 0,
        p50Ms: percentile(0.5), p95Ms: percentile(0.95), maxMs: entry.max
      };
    }
    return {
      schemaVersion: 1, enabled, elapsedMs: Math.max(0, performance.now() - startedAt),
      counters: { ...counters }, gauges: { ...gauges }, timings: distributions,
      sdk: Object.fromEntries(Object.entries(sdk).map(([key, value]) => [key, { ...value }])),
      dom: {
        elements: document.getElementsByTagName('*').length,
        contentResults: document.querySelectorAll('#content-search-results .content-result').length,
        editorBooks: document.querySelectorAll('#booksEditor > *').length,
        layoutCheckboxes: document.querySelectorAll('#cardLayoutRules input[type="checkbox"]').length
      },
      jsHeapBytes: performance.memory?.usedJSHeapSize ?? null
    };
  }

  window.HomeDiagnostics = Object.freeze({
    enable, disable, reset, snapshot, attachSdk, count, gauge, sample,
    get enabled() { return enabled; }
  });
  if (window.BOOK_HOME_DIAGNOSTICS === true) enable();
})();
