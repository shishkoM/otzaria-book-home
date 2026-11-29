const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function setup() {
  let time = 0;
  class Storage {
    constructor() { this.values = new Map(); }
    setItem(key, value) { this.values.set(key, String(value)); }
  }
  const localStorage = new Storage();
  const sessionStorage = new Storage();
  const window = { localStorage, sessionStorage };
  const context = {
    window, Storage, TextEncoder,
    performance: { now: () => ++time },
    document: { getElementsByTagName: () => [], querySelectorAll: () => [] }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'diagnostics.js'), 'utf8'), context);
  return { window, Storage, originalStorage: Storage.prototype.setItem, api: window.HomeDiagnostics };
}

test('diagnostics are disabled until opted in and omit actual payloads and storage keys', async () => {
  const { window, Storage, originalStorage, api } = setup();
  const originalCall = async () => ({ text: 'private answer' });
  window.Otzaria = { call: originalCall };
  api.count('unused'); api.sample('unused', 4); api.gauge('unused', 1);
  assert.equal(JSON.stringify(api.snapshot().counters), '{}');
  assert.equal(window.Otzaria.call, originalCall);
  api.enable();
  await window.Otzaria.call('library.findBooks', { query: 'private query' });
  window.sessionStorage.setItem('private key', 'private storage data');
  const result = api.snapshot();
  assert.equal(result.sdk['library.findBooks'].calls, 1);
  assert.ok(result.sdk['library.findBooks'].requestBytes > 0);
  assert.ok(result.sdk['library.findBooks'].responseBytes > 0);
  assert.equal(result.counters['sessionStorage.writes'], 1);
  assert.ok(!JSON.stringify(result).includes('private'));
  api.disable();
  assert.equal(window.Otzaria.call, originalCall);
  assert.equal(Storage.prototype.setItem, originalStorage);
});

test('SDK instrumentation preserves stream results, errors, cancellation, receiver and return value', async () => {
  const { window, api } = setup();
  let cancellationValue;
  const originalCall = function (method) {
    assert.equal(this, window.Otzaria);
    if (method === 'library.findBooks') throw new Error('synthetic');
    return {
      [Symbol.asyncIterator]() { return {
        async next() { return { done: false, value: { results: [1] } }; },
        async return(value) { cancellationValue = value; return { done: true, value }; }
      }; }
    };
  };
  window.Otzaria = { call: originalCall };
  api.enable();
  assert.throws(() => window.Otzaria.call('library.findBooks'), /synthetic/);
  const iterator = window.Otzaria.call('search.query', {})[Symbol.asyncIterator]();
  assert.deepEqual((await iterator.next()).value.results, [1]);
  assert.equal((await iterator.return(42)).value, 42);
  assert.equal(cancellationValue, 42);
  const result = api.snapshot();
  assert.equal(result.sdk['search.query'].chunks, 1);
  assert.equal(result.sdk['search.query'].cancellations, 1);
  assert.equal(result.sdk['library.findBooks'].errors, 1);
  api.disable();
});

test('diagnostics bound metric cardinality and timing samples', () => {
  const { api } = setup();
  api.enable();
  for (let i = 0; i < 400; i++) {
    api.sample('render', i);
    api.count(`counter${i}`);
    api.gauge(`gauge${i}`, i);
  }
  const result = api.snapshot();
  assert.equal(result.timings.render.count, 400);
  assert.equal(result.timings.render.recentSamples, 256);
  assert.equal(result.timings.render.maxMs, 399);
  assert.ok(Object.keys(result.counters).length <= 81);
  assert.ok(Object.keys(result.gauges).length <= 81);
  api.disable();
});
