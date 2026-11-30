const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'script.js'), 'utf8');

// Load actual production functions. Small controlled SDK/clock doubles measure
// requests and ownership, not timing on a simulated DOM.
function fn(name) {
  const match = new RegExp(`^  (?:async )?function ${name}\\(`, 'm').exec(source);
  assert.ok(match, `production function ${name} exists`);
  const end = source.indexOf('\n  }', match.index);
  return source.slice(match.index, end + 4);
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
async function settle() { for (let i = 0; i < 16; i += 1) await Promise.resolve(); }
function clock() {
  let now = 100000, serial = 0;
  const timers = new Map();
  return {
    timers,
    Date: class extends Date { static now() { return now; } },
    setTimeout(callback, delay) { const id = ++serial; timers.set(id, { callback, at: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    runNext() {
      const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
      assert.ok(next, 'a timer is scheduled');
      now = next[1].at; timers.delete(next[0]); next[1].callback();
    }
  };
}
function harness(names, extra = {}) {
  const c = clock();
  const sandbox = {
    console: { warn() {}, debug() {}, error() {} },
    setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, Date: c.Date,
    queueMicrotask, Map, Set, Promise, JSON, Number, String, Array, Object,
    document: { visibilityState: 'visible' },
    pluginSuspended: false, runtimePaused: false, runtimeGeneration: 0,
    window: { Otzaria: { call: async () => [] } },
    unwrapHostResponse: (response) => response?.success === true ? response.data : response,
    hostErrorDetails: (error) => ({ code: error?.code || '', retryable: false }),
    ...extra
  };
  vm.createContext(sandbox);
  vm.runInContext(names.map(fn).join('\n'), sandbox);
  sandbox.clock = c;
  return sandbox;
}
const monitorFunctions = [
  'runtimeBackgroundActive', 'readCurrentReaderState', 'currentOpenTabsSignature',
  'stopClosedBooksMonitor', 'scheduleClosedBooksMonitor', 'monitorClosedBooks', 'startClosedBooksMonitor'
];
function monitorHarness(call) {
  return harness(monitorFunctions, {
    closedBooksMonitorEnabled: false, closedBooksMonitorGeneration: 0,
    closedBooksMonitorTimer: null, closedBooksMonitorRunning: false,
    closedBooksMonitorDelay: 1500, openTabsSignature: null, readerStatePromise: null, readerStateRequestGeneration: -1,
    readerTabs: (state) => state.openTabs || [], historyIdentity: (book) => String(book.id),
    loadClosedHistory: async () => {}, window: { Otzaria: { call } }
  });
}

test('100 monitor restarts during a pending RPC retain one timer and stop stays stopped', async () => {
  const rpc = deferred(); let calls = 0;
  const h = monitorHarness(() => { calls++; return rpc.promise; });
  h.startClosedBooksMonitor(); h.clock.runNext(); await settle();
  for (let i = 0; i < 100; i++) h.startClosedBooksMonitor();
  assert.equal(calls, 1);
  assert.equal(h.clock.timers.size, 0);
  rpc.resolve({ openTabs: [] }); await settle();
  assert.equal(h.clock.timers.size, 1);
  h.stopClosedBooksMonitor();
  assert.equal(h.clock.timers.size, 0);
  const second = deferred(); h.window.Otzaria.call = () => second.promise;
  h.startClosedBooksMonitor(); h.clock.runNext(); await settle();
  h.stopClosedBooksMonitor(); second.resolve({ openTabs: [] }); await settle();
  assert.equal(h.clock.timers.size, 0, 'completion after stop does not resurrect a poll');
});

test('hidden/suspended monitor never starts and visible idle polling backs off', async () => {
  let calls = 0;
  const h = monitorHarness(async () => { calls++; return { openTabs: [] }; });
  h.document.visibilityState = 'hidden'; h.startClosedBooksMonitor();
  assert.equal(h.clock.timers.size, 0);
  h.document.visibilityState = 'visible'; h.pluginSuspended = true; h.startClosedBooksMonitor();
  assert.equal(h.clock.timers.size, 0);
  h.pluginSuspended = false; h.startClosedBooksMonitor();
  for (let i = 0; i < 8; i++) { h.clock.runNext(); await settle(); assert.equal(h.clock.timers.size, 1); }
  assert.equal(calls, 8); assert.equal(h.closedBooksMonitorDelay, 15000);
});

test('history event storm shares one active refresh and one latest follow-up', async () => {
  let calls = 0, active = 0, maximum = 0;
  const gates = [deferred(), deferred()];
  const h = harness(['runtimeBackgroundActive', 'loadClosedHistory'], {
    closedHistoryVisibleLimit: 10, closedHistoryRefreshPromise: null,
    closedHistoryRefreshPending: null, lastClosedHistoryRefresh: 0,
    async refreshClosedHistoryOnce() {
      maximum = Math.max(maximum, ++active);
      await gates[calls++].promise; active--;
    }
  });
  const pending = h.loadClosedHistory({ force: true });
  for (let i = 0; i < 100; i++) assert.equal(h.loadClosedHistory({ force: true }), pending);
  assert.equal(calls, 1);
  gates[0].resolve(); await settle(); assert.equal(calls, 2);
  gates[1].resolve(); await pending; await settle();
  assert.equal(calls, 2); assert.equal(maximum, 1);
});

test('monitor and history share a reader state request', async () => {
  let calls = 0; const rpc = deferred();
  const h = monitorHarness(() => { calls++; return rpc.promise; });
  h.startClosedBooksMonitor(); h.clock.runNext(); await settle();
  const state = h.readCurrentReaderState();
  assert.equal(calls, 1);
  rpc.resolve({ openTabs: [{ id: 1 }] });
  await state; await settle();
  assert.equal(h.readerStatePromise, null);
});

const treeFunctions = [
  'runtimeBackgroundActive', 'numericBookId', 'normalizeSearchText', 'finderBookFolderKey', 'treeBookKey',
  'invalidateLibraryCaches', 'flattenLibraryTree', 'getLibraryTreeBooks', 'findPathBooks', 'enrichCategoryPathsBulk'
];
function treeHarness(extra = {}) {
  return harness(treeFunctions, {
    libraryTreeCache: null, libraryTreePromise: null, libraryTreeSequence: 0,
    libraryTreeExpiresAt: 0, libraryTreeUnavailable: false, libraryTreeRetryAfter: 0, LIBRARY_CACHE_TTL_MS: 300000,
    LIBRARY_PATH_MAX_BOOKS: 100000, LIBRARY_PATH_MAX_CHARACTERS: 16 * 1024 * 1024,
    libraryMetadataCache: new Map(), libraryMetadataBytes: 0, SEARCH_LIMIT: 10,
    ...extra
  });
}

test('an old tree request cannot publish or clear a replacement request', async () => {
  const old = deferred(), fresh = deferred(); let calls = 0;
  const h = treeHarness({ window: { Otzaria: { call: () => ++calls === 1 ? old.promise : fresh.promise } } });
  const first = h.getLibraryTreeBooks(); h.invalidateLibraryCaches();
  const second = h.getLibraryTreeBooks();
  old.resolve({ title: 'old', books: [{ id: 1, title: 'old' }] }); await first; await settle();
  assert.equal(h.libraryTreePromise, second);
  assert.equal(h.libraryTreeCache, null);
  fresh.resolve({ title: 'new', books: [{ id: 2, title: 'new' }] });
  const actual = await second; await settle();
  assert.equal(actual[0].title, 'new'); assert.equal(h.libraryTreePromise, null);
  assert.equal(await h.getLibraryTreeBooks(), actual); assert.equal(calls, 2);
});

test('path projection preserves order, strips heavy metadata and normalizes once', async () => {
  const h = treeHarness();
  const rows = await h.flattenLibraryTree({ title: 'תּוֹרָה', categories: [
    { title: 'ספר א', books: [{ id: 1, title: 'ראשון', content: 'large text' }] },
    { title: 'ספר ב', books: [{ id: 2, title: 'שני' }] }
  ] });
  assert.equal(rows.length, 2); assert.equal(rows[0].id, 1);
  assert.equal(rows[0].content, undefined); assert.equal(rows[0]._normalizedPath, 'תורה ספר א');
  assert.equal(rows[0].categoryPath, 'תּוֹרָה\\ספר א');
  h.libraryTreeCache = rows; h.libraryTreeExpiresAt = Infinity;
  const matches = await h.findPathBooks('תורה ספר א', [], () => true);
  assert.equal(matches[0].id, 1);
});

test('broad path searches stop at 20 matches instead of filtering the library', async () => {
  let visits = 0;
  const rows = Array.from({ length: 100 }, (_, id) => ({ id, title: String(id), type: 'text',
    get _normalizedPath() { visits++; return 'folder'; }
  }));
  const h = treeHarness({ libraryTreeCache: rows, libraryTreeExpiresAt: Infinity });
  const result = await h.findPathBooks('folder', [], () => true);
  assert.equal(result.length, 20);
  assert.equal(visits, 40, '20 predicate reads plus 20 compact row copies');
});

test('bulk paths send only missing identities and stop before stale follow-up', async () => {
  const calls = [];
  const h = treeHarness({ window: { Otzaria: { call: async (method, payload) => {
    calls.push(payload); return ['folder'];
  } } } });
  const rows = await h.enrichCategoryPathsBulk([{ id: 1, categoryPath: 'known' }, { id: 2 }]);
  assert.equal(JSON.stringify(calls), '[{"ids":[2]}]'); assert.equal(rows[1].categoryPath, 'folder');
  await h.enrichCategoryPathsBulk([{ id: 3 }], () => false); assert.equal(calls.length, 1);
});

const metadataFunctions = ['runtimeBackgroundActive', 'numericBookId', 'normalizeSearchText', 'finderBookFolderKey',
  'metadataIdentity', 'compactBookMetadata', 'mergeBookMetadata', 'cacheBookMetadata', 'pumpBookMetadataQueue',
  'enrichBookMetadata', 'enrichVisibleBooks'];
function metadataHarness(call) {
  return harness(metadataFunctions, {
    METADATA_CACHE_LIMIT: 4, METADATA_CACHE_MAX_BYTES: 10000, METADATA_MAX_CONCURRENT: 2, METADATA_QUEUE_LIMIT: 4,
    LIBRARY_CACHE_TTL_MS: 300000, libraryTreeSequence: 0, libraryMetadataBytes: 0, libraryMetadataActive: 0,
    libraryMetadataCache: new Map(), libraryMetadataPending: new Map(), libraryMetadataQueue: [],
    window: { Otzaria: { call } }
  });
}

test('metadata dedupes overlapping requests, preserves exact reference and retries failures', async () => {
  let calls = 0; const rpc = deferred();
  const h = metadataHarness(() => { calls++; return rpc.promise; });
  const book = { id: 1, title: 'book', index: 51, requestedRef: 'exact' };
  const a = h.enrichBookMetadata(book), b = h.enrichBookMetadata(book);
  assert.equal(calls, 1);
  rpc.resolve({ id: 1, title: 'other', index: 0, categoryPath: 'folder', type: 'text', authors: ['author'], content: 'unused' });
  const result = await a; await b;
  assert.equal(result.index, 51); assert.equal(result.requestedRef, 'exact'); assert.equal(result.title, 'book');
  assert.equal(result.content, undefined); assert.equal(result.categoryPath, 'folder');
  await h.enrichBookMetadata(book); assert.equal(calls, 1);
  h.window.Otzaria.call = async () => { calls++; throw new Error('transient'); };
  await h.enrichBookMetadata({ id: 2 }); await settle(); await h.enrichBookMetadata({ id: 2 });
  assert.equal(calls, 3);
});

test('metadata bounds parallel work/cache and suppresses obsolete queued calls', async () => {
  const gates = []; let calls = 0, live = true;
  const h = metadataHarness(() => { calls++; const gate = deferred(); gates.push(gate); return gate.promise; });
  const requests = Array.from({ length: 8 }, (_, id) => h.enrichBookMetadata({ id }, { isCurrent: () => live }));
  assert.equal(calls, 2); assert.equal(h.libraryMetadataQueue.length, 4);
  live = false; gates.forEach((gate) => gate.resolve({ title: 'old' }));
  await Promise.all(requests); assert.equal(calls, 2); assert.equal(h.libraryMetadataQueue.length, 0);
  h.window.Otzaria.call = async (_method, identity) => ({ title: String(identity.id) });
  for (let id = 10; id < 20; id++) await h.enrichBookMetadata({ id });
  assert.equal(h.libraryMetadataCache.size, 4);
});

test('known no-image and absent plugins are negative-cached', () => {
  const h = harness(['normalizePluginCatalogName', 'catalogPluginIndexes', 'findCatalogPlugin',
    'compactPluginCatalog', 'cacheCatalogForInstalled', 'pluginHasCachedCatalogRecord', 'absolutePluginImage']);
  const installed = [{ pluginId: 'one', name: 'One' }, { pluginId: 'two', name: 'Two' }];
  const catalog = h.cacheCatalogForInstalled([{ pluginId: 'one', name: 'One', image: null }], installed);
  const indexes = h.catalogPluginIndexes(catalog);
  assert.equal(h.pluginHasCachedCatalogRecord(installed[0], indexes), true);
  assert.equal(h.pluginHasCachedCatalogRecord(installed[1], indexes), true);
  assert.equal(h.pluginHasCachedCatalogRecord({ pluginId: 'new', name: 'New' }, indexes), false);
});

test('image probes bound concurrency and queue, dedupe, abort and resume without hidden work', async () => {
  const gates = []; let calls = 0;
  const h = harness(['runtimeBackgroundActive', 'pluginImageWorkActive', 'trimPluginImageCache',
    'pumpPluginImageQueue', 'sharedPluginImageLoad', 'stopPluginImageWork', 'resumePluginImageWork'], {
    pluginImagesAllowed: true, pluginImageLoads: new Map(), pluginImageQueue: [], pluginImageAborters: new Set(),
    pluginImageActiveLoads: 0, pluginImageGeneration: 0, pluginImageRetryTimer: null,
    activePluginCatalogIterator: null, PLUGIN_IMAGE_MAX_CONCURRENT: 2, PLUGIN_IMAGE_QUEUE_LIMIT: 3,
    PLUGIN_IMAGE_CACHE_LIMIT: 4, PLUGIN_ICON_FULL_REFRESH_INTERVAL_MS: 86400000,
    scheduleVisiblePluginImages() {},
    probePluginImage(url) {
      calls++; const gate = deferred(); const abort = () => gate.reject(new Error('paused'));
      h.pluginImageAborters.add(abort);
      gates.push({ gate, url });
      return gate.promise.finally(() => h.pluginImageAborters.delete(abort));
    }
  });
  const first = h.sharedPluginImageLoad('same');
  assert.equal(h.sharedPluginImageLoad('same'), first);
  const all = [first, ...Array.from({ length: 6 }, (_, i) => h.sharedPluginImageLoad(`image-${i}`))];
  const done = Promise.allSettled(all);
  assert.equal(calls, 2); assert.equal(h.pluginImageQueue.length, 3);
  h.document.visibilityState = 'hidden'; h.stopPluginImageWork();
  await done; await settle();
  assert.equal(h.pluginImageQueue.length, 0); assert.equal(h.pluginImageActiveLoads, 0); assert.equal(calls, 2);
  await assert.rejects(h.sharedPluginImageLoad('hidden'));
  assert.equal(calls, 2);
  h.document.visibilityState = 'visible'; h.resumePluginImageWork();
  const resumed = h.sharedPluginImageLoad('same');
  assert.equal(calls, 3); gates.at(-1).gate.resolve('same'); await resumed;
});

test('a new activation waits for an old reader RPC then obtains a fresh snapshot', async () => {
  const gates = [deferred(), deferred()]; let calls = 0;
  const h = monitorHarness(() => gates[calls++].promise);
  const old = h.readCurrentReaderState(); await settle();
  h.runtimeGeneration++;
  const fresh = h.readCurrentReaderState();
  assert.equal(calls, 1);
  gates[0].resolve({ openTabs: [{ id: 1 }] }); await old; await settle();
  assert.equal(calls, 2);
  gates[1].resolve({ openTabs: [{ id: 2 }] });
  assert.equal((await fresh).openTabs[0].id, 2);
});

test('title identities appear before slow reference, path and metadata; selection identity stays stable', async () => {
  const titles = deferred(), refs = deferred(), paths = deferred(), metadata = deferred();
  const rendered = [];
  const h = harness(['runtimeBackgroundActive', 'numericBookId', 'normalizeSearchText', 'finderBookFolderKey',
    'treeBookKey', 'normalizeBooks', 'referenceLocationKey', 'dedupeFinderResults', 'finderResultKey', 'publishFinderResults', 'searchBooks'], {
    MIN_QUERY_LENGTH: 2, SEARCH_LIMIT: 10, searchSequence: 0, activeResultIndex: -1, currentBooks: [],
    libraryTreeUnavailable: false,
    finderHostCall: () => titles.promise, findReferenceBooks: () => refs.promise,
    findPathBooks: () => paths.promise, enrichVisibleBooks: () => metadata.promise,
    enrichCategoryPathsBulk: async (books) => books, englishKeyboardToHebrew: () => null,
    setStatus() {}, clearResults() { h.currentBooks = []; },
    renderResults(books) { h.currentBooks = books; rendered.push(books); }
  });
  const pending = h.searchBooks('query');
  titles.resolve([{ id: 1, title: 'first' }, { id: 2, title: 'second' }]); await settle();
  assert.equal(h.currentBooks.length, 2, 'no metadata/reference response is needed for useful titles');
  h.activeResultIndex = 1;
  refs.resolve([{ id: 3, title: 'reference', requestedReference: 'query', index: 17 }]); await settle();
  assert.equal(h.currentBooks[1].id, 2); assert.equal(h.activeResultIndex, 1);
  h.searchSequence++;
  const before = rendered.length;
  paths.resolve([{ id: 4, title: 'stale path' }]);
  metadata.resolve([{ id: 1, title: 'old metadata' }]);
  await pending;
  assert.equal(rendered.length, before, 'a new input invalidates all delayed secondary stages');
});

test('late stored reference preferences cannot overwrite a user change', async () => {
  const value = deferred();
  const h = harness(['ensureReferenceFinderSettings', 'loadReferenceFinderSettings'], {
    referenceFinderSettingsPromise: null, referenceFinderSettingsRevision: 0,
    includePersonalReferenceBooks: true, referencePersonalBooksToggle: {},
    window: { Otzaria: { call: () => value.promise } }
  });
  const initial = h.ensureReferenceFinderSettings();
  assert.equal(h.ensureReferenceFinderSettings(), initial);
  h.referenceFinderSettingsRevision++;
  h.includePersonalReferenceBooks = false;
  value.resolve(true); await initial;
  assert.equal(h.includePersonalReferenceBooks, false);
  assert.equal(h.referencePersonalBooksToggle.checked, false);
});


test('finder keys keep same-title external books and UID-only books distinct', () => {
  const h = harness(['numericBookId', 'normalizeSearchText', 'finderBookFolderKey', 'treeBookKey', 'referenceLocationKey']);
  const one = { title: 'Same title', external: { provider: 'provider', id: 'one' } };
  const two = { title: 'Same title', external: { provider: 'provider', id: 'two' } };
  assert.notEqual(h.treeBookKey(one), h.treeBookKey(two));
  assert.notEqual(h.referenceLocationKey(one), h.referenceLocationKey(two));
  assert.notEqual(h.treeBookKey({ bookUid: 'one' }), h.treeBookKey({ bookUid: 'two' }));
});

test('plugin initialization waits while hidden, shares one request and retries an interrupted activation', async () => {
  const gates = [deferred(), deferred()]; let calls = 0;
  const h = harness(['runtimeBackgroundActive', 'initializeInstalledPluginShortcutsOnce'], {
    pluginShortcutsInitializedThisInstance: false, pluginShortcutsInitializationPromise: null,
    pluginShortcutsInitializationGeneration: -1,
    loadInstalledPluginShortcuts: () => gates[calls++].promise
  });
  h.runtimePaused = true;
  await h.initializeInstalledPluginShortcutsOnce(); assert.equal(calls, 0);
  h.runtimePaused = false;
  const old = h.initializeInstalledPluginShortcutsOnce();
  assert.equal(h.initializeInstalledPluginShortcutsOnce(), old); assert.equal(calls, 1);
  h.runtimeGeneration++;
  const fresh = h.initializeInstalledPluginShortcutsOnce(); assert.equal(calls, 2);
  gates[0].resolve(true); await old;
  assert.equal(h.pluginShortcutsInitializedThisInstance, false);
  assert.equal(h.pluginShortcutsInitializationPromise, fresh);
  gates[1].resolve(true); await fresh; await settle();
  assert.equal(h.pluginShortcutsInitializedThisInstance, true);
  await h.initializeInstalledPluginShortcutsOnce(); assert.equal(calls, 2);
});

test('initial plugin loader starts no hidden work and ignores a delayed list after suspension', async () => {
  const list = deferred(); let calls = 0, reads = 0, renders = 0;
  const h = harness(['runtimeBackgroundActive', 'loadInstalledPluginShortcuts'], {
    pluginCatalogLoadSequence: 0, pluginsStatus: {}, pluginShortcuts: { replaceChildren() {} },
    window: { Otzaria: { call() { calls++; return list.promise; } } },
    readCachedPluginCatalog: async () => { reads++; return []; },
    readPluginIconLastFullRefresh: async () => { reads++; return 0; },
    ensureHiddenPluginPreferences: async () => true,
    renderInstalledPluginShortcuts() { renders++; }
  });
  h.runtimePaused = true;
  assert.equal(await h.loadInstalledPluginShortcuts(), false);
  assert.equal(calls, 0); assert.equal(reads, 0);
  h.runtimePaused = false;
  const pending = h.loadInstalledPluginShortcuts();
  assert.equal(calls, 1); assert.equal(reads, 2);
  h.runtimePaused = true; h.runtimeGeneration++;
  list.resolve([{ pluginId: 'late', name: 'Late plugin' }]);
  assert.equal(await pending, false); assert.equal(renders, 0);
});

test('fallback catalog completion after hidden cannot render or start a network follow-up', async () => {
  const cached = deferred(); let renders = 0, fetches = 0;
  const h = harness(['runtimeBackgroundActive', 'loadInstalledPluginShortcuts'], {
    pluginCatalogLoadSequence: 0, pluginsStatus: {}, pluginShortcuts: { replaceChildren() {} },
    window: { Otzaria: { call: async () => { throw new Error('list unavailable'); } } },
    readCachedPluginCatalog: () => cached.promise, readPluginIconLastFullRefresh: async () => 0,
    ensureHiddenPluginPreferences: async () => true,
    studyLinksInstalled: false, studyLinksPluginInfo: null,
    importStudyLinksButton: { classList: { add() {} } },
    compactPluginCatalog: (catalog) => catalog,
    renderInstalledPluginShortcuts() { renders++; },
    fetchPluginCatalog() { fetches++; return Promise.resolve([]); },
    pluginImagesAllowed: true
  });
  const pending = h.loadInstalledPluginShortcuts(); await settle();
  h.runtimePaused = true; h.runtimeGeneration++;
  cached.resolve([]); assert.equal(await pending, false);
  assert.equal(renders, 0); assert.equal(fetches, 0);
});

test('catalog failures have a 30-second cooldown across resume, then retry and clear on success', async () => {
  let calls = 0, succeed = false;
  const h = harness(['runtimeBackgroundActive', 'pluginImageWorkActive', 'fetchPluginCatalog'], {
    pluginImagesAllowed: true, pluginCatalogRequest: null, pluginCatalogRequestGeneration: -1,
    pluginCatalogRetryAfter: 0, pluginImageGeneration: 0, activePluginCatalogIterator: null,
    PLUGIN_CATALOG_FAILURE_RETRY_MS: 30000, PLUGIN_CATALOG_URL: 'https://otzaria.org/api/plugins',
    PLUGIN_CATALOG_MAX_BYTES: 2 * 1024 * 1024,
    window: { Otzaria: { call() {
      calls++;
      return { [Symbol.asyncIterator]: async function* () {
        if (!succeed) throw new Error('offline');
        yield { type: 'response', status: 200 };
        yield { type: 'data', body: '[{"name":"Known","image":null}]' };
      } };
    } } }
  });
  await assert.rejects(h.fetchPluginCatalog(), /offline/);
  assert.equal(h.pluginCatalogRetryAfter, 130000);
  h.pluginImageGeneration++;
  for (let i = 0; i < 100; i++) await assert.rejects(h.fetchPluginCatalog(), /cooling down/);
  assert.equal(calls, 1, 'resume/focus storms do not bypass the failure TTL');
  h.Date = { now: () => 130001 }; succeed = true;
  const result = await h.fetchPluginCatalog();
  assert.equal(result[0].name, 'Known'); assert.equal(calls, 2); assert.equal(h.pluginCatalogRetryAfter, 0);
});

test('permission transitions clear catalog failure state while unchanged permissions preserve it', () => {
  let stops = 0, resumes = 0;
  const h = harness(['updatePluginImagePermission'], {
    pluginImagesAllowed: true, pluginCatalogRetryAfter: 130000,
    stopPluginImageWork() { stops++; }, resumePluginImageWork() { resumes++; }
  });
  h.updatePluginImagePermission(true); assert.equal(h.pluginCatalogRetryAfter, 130000);
  h.updatePluginImagePermission(false); assert.equal(h.pluginCatalogRetryAfter, 0); assert.equal(stops, 1);
  h.pluginCatalogRetryAfter = 999999;
  h.updatePluginImagePermission(true); assert.equal(h.pluginCatalogRetryAfter, 0); assert.equal(resumes, 2);
});
