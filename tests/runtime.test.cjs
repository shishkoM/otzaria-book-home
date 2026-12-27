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
  assert.equal(rows[0].content, undefined); assert.equal(rows.pathRanges[0].normalized, 'תורה ספר א');
  assert.equal(rows[0].categoryPath, 'תּוֹרָה\\ספר א');
  h.libraryTreeCache = rows; h.libraryTreeExpiresAt = Infinity;
  const matches = await h.findPathBooks('תורה ספר א', [], () => true);
  assert.equal(matches[0].id, 1);
});

test('broad path searches stop at 20 matches instead of filtering the library', async () => {
  const h = treeHarness();
  const rows = await h.flattenLibraryTree({title:'folder',books:Array.from({length:100},(_,id)=>({id,title:String(id)}))});
  h.libraryTreeCache=rows; h.libraryTreeExpiresAt=Infinity;
  const metrics={comparisons:0};
  const result = await h.findPathBooks('folder', [], () => true, metrics);
  assert.equal(result.length, 20);
  assert.equal(metrics.comparisons,1);
});

test('reappearing paths, duplicate IDs and accented names preserve traversal order',async()=>{
  const h=treeHarness();
  const group=(path,id,source)=>({path,books:[{id,source,title:'א'}]});
  h.libraryTreeCache=await h.flattenLibraryTree({categories:[
    group('תּוֹרָה/א',1,'a'),group('תורה/ב',2,'b'),group('תּוֹרָה/א',1,'a'),group('תּוֹרָה/א',1,'c')]});
  h.libraryTreeExpiresAt=Infinity;
  const found=await h.findPathBooks('תורה',[{id:1,source:'a'}]);
  assert.equal(found.map(b=>b.source).join(','),'b,c');
});

const metadataFunctions = ['runtimeBackgroundActive', 'numericBookId', 'normalizeSearchText', 'finderBookFolderKey',
  'metadataIdentity', 'metadataCacheKey', 'compactBookMetadata', 'mergeBookMetadata', 'cacheBookMetadata', 'pumpBookMetadataQueue',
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
    MIN_QUERY_LENGTH: 2, NATIVE_TITLE_MIN_QUERY_LENGTH: 3, SEARCH_LIMIT: 10, NATIVE_TITLE_SEARCH_LIMIT: Number.MAX_SAFE_INTEGER, searchSequence: 0, activeResultIndex: -1, currentBooks: [],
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
    pluginListLoadSequence: 0, pluginsStatus: {}, pluginShortcuts: { replaceChildren() {} },
    window: { Otzaria: { call() { calls++; return list.promise; } } },
    ensureHiddenPluginPreferences: async () => { reads++; return true; },
    renderInstalledPluginShortcuts() { renders++; }
  });
  h.runtimePaused = true;
  assert.equal(await h.loadInstalledPluginShortcuts(), false);
  assert.equal(calls, 0); assert.equal(reads, 0);
  h.runtimePaused = false;
  const pending = h.loadInstalledPluginShortcuts();
  assert.equal(calls, 1); assert.equal(reads, 1);
  h.runtimePaused = true; h.runtimeGeneration++;
  list.resolve([{ pluginId: 'late', name: 'Late plugin' }]);
  assert.equal(await pending, false); assert.equal(renders, 0);
});

test('unavailable installed list never falls back to the Store, even if old cache exists', async () => {
  const list = deferred(); let renders = 0, calls = [];
  const h = harness(['runtimeBackgroundActive', 'loadInstalledPluginShortcuts'], {
    pluginListLoadSequence: 0, pluginsStatus: {}, pluginShortcuts: { replaceChildren() {} },
    window: { Otzaria: { call(method) { calls.push(method); return list.promise; } } },
    ensureHiddenPluginPreferences: async () => true,
    renderInstalledPluginShortcuts() { renders++; }
  });
  const pending = h.loadInstalledPluginShortcuts();
  list.reject(new Error('unavailable'));
  assert.equal(await pending, false);
  assert.equal(renders, 0);
  assert.deepEqual(calls, ['plugin.listInstalled']);
  assert.match(h.pluginsStatus.textContent, /אינה זמינה/);
});

function identities(lookup, metadata = () => null) {
  const calls = [];
  const h = harness([...metadataFunctions, 'bookResolutionIdentity','normalizeCardExternalIdentity',
    'matchesBookIdentity','resolveBookBatches','resolveCardBooksCanonical','sanitizeCardBook',
    'mergeCanonicalBookIdentity','enrichCategoryPathsBulk'], {
    CARD_BOOK_TYPES:new Set(['pdf','text','external']), CARD_IDENTITY_TEXT_LIMIT:2000,
    CARD_MAX_POSITIONS_PER_BOOK:50, CARD_RESOLVE_BATCH_SIZE:100,
    METADATA_MAX_CONCURRENT:4,METADATA_QUEUE_LIMIT:512, METADATA_CACHE_LIMIT:200,
    LIBRARY_CACHE_TTL_MS:300000, libraryTreeCache:null, libraryTreeExpiresAt:0,
    METADATA_CACHE_MAX_BYTES:500000,libraryTreeSequence:1,libraryMetadataBytes:0,
    libraryMetadataActive:0,libraryMetadataCache:new Map(),libraryMetadataPending:new Map(),libraryMetadataQueue:[],
    t:s=>s, window:{Otzaria:{call:async(method,payload)=>{
      calls.push({method,payload});
      if(method==='library.getBookMetadata')return metadata(payload);
      if(method!=='library.resolveBooks')throw Error(method);
      return payload.items.map(row => Object.keys(row).every(key=>['type','source','id','bookId','external'].includes(key)) ?
        lookup(row) : null);
    }}}
  });
  return {h,calls};
}
const sampleBook=(id,source='library')=>({id,bookUid:source+id,source,bookId:'title'+id,title:'title'+id,type:'text'});

test('200 exact identities, stable order and positions, no title RPCs',async()=>{
  const {h,calls}=identities(({id,source})=>sampleBook(id,source));
  const books=Array.from({length:200},(_,i)=>({...sampleBook(i),positions:[{index:0},{index:7}],positionMode:'last'}));
  const before=JSON.stringify(books);
  const result=await h.resolveCardBooksCanonical(books);
  assert.equal(JSON.stringify(books),before);
  assert.deepEqual(calls.map(c=>c.payload.items.length),[100,100]);
  assert.equal(result[199].bookUid,'library199');
  assert.equal(result[2].positions[1].index,7);
  assert.equal(result[2].positionMode,'last');
});

test('UID mismatch fails closed, without selecting a title match, and manual repair retains unresolved rows', async()=>{
  const {h,calls}=identities(()=>({...sampleBook(1),bookUid:'another'}),()=>sampleBook(1,'different-source'));
  await assert.rejects(h.resolveCardBooksCanonical([sampleBook(1)]),/מהדורה/);
  const proposed=await h.resolveCardBooksCanonical([sampleBook(1)],{review:true});
  assert.equal(proposed[0],null);
  assert.equal(calls.some(c=>c.method==='library.findBooks'),false);
  assert.deepEqual(Object.keys(calls[1].payload),['bookUid']);
});

test('UID-only fallback, identical local IDs across sources and provider keys',async()=>{
  const ext={type:'external',external:{provider:'otzar',id:17},title:'External',bookId:'External'};
  const {h,calls}=identities(({id,source,external})=>external?ext:sampleBook(id,source),()=>sampleBook(3));
  const books=await h.resolveCardBooksCanonical([sampleBook(1),sampleBook(1,'personal'),{bookUid:'library3',type:'text',title:'known'},ext]);
  assert.equal(books[0].bookUid,'library1');assert.equal(books[1].bookUid,'personal1');
  assert.equal(books[2].id,3);assert.equal(books[3].external.id,17);
  assert.equal(calls.length,2);
});

test('110 missing paths use two batches, preserving different hits in one book and using cached paths',async()=>{
  const {h,calls}=identities(({id})=>({...sampleBook(id),categoryPath:'chapter '+id}));
  const books=Array.from({length:110},(_,i)=>({...sampleBook(i),index:3}));
  books.push({...sampleBook(0),index:90});
  const enriched=await h.enrichVisibleBooks(await h.enrichCategoryPathsBulk(books),()=>true);
  assert.equal(enriched[110].index,90);assert.equal(enriched[110].categoryPath,'chapter 0');
  assert.equal(enriched[0].index,3);
  await h.enrichCategoryPathsBulk(books);
  assert.deepEqual(calls.map(c=>c.payload.items.length),[100,10]);
});

test('path finder loads only a matching subtree, bounds large results and invalidates its cache', async () => {
  const calls = [];
  const h = treeHarness({ window: { Otzaria: { call: async (method, args) => {
    assert.equal(method, 'library.getTree');
    calls.push(args);
    if (!args.includeBooks) return {path:'/', categories:[{path:'/אוסף'}, {path:'/אחר'}]};
    assert.equal(args.path, '/אוסף');
    return {path:args.path, books:Array.from({length:100001}, (_,i)=>({bookUid:'u'+i,title:'ספר '+i}))};
  } } } });
  assert.equal((await h.findPathBooks('חסר', [])).length, 0);
  assert.equal(calls.length, 1);
  const found = await h.findPathBooks('אוסף', [{bookUid:'u0'}]);
  assert.equal(found.length, 20);
  assert.equal(found[0].bookUid, 'u1');
  assert.equal(h.libraryTreeCache.branches.get('/אוסף').length, 21);
  assert.equal((await h.findPathBooks('אוס', [])).length, 20);
  assert.equal(calls.length, 2);
  h.invalidateLibraryCaches();
  await h.findPathBooks('חסר', []);
  assert.equal(calls.length, 3);
});


test('native title finder receives the full ranked result set and merges independent lookups without losing positions', async () => {
  assert.match(source, /const NATIVE_TITLE_SEARCH_LIMIT = Number\.MAX_SAFE_INTEGER;/,
    'the plugin must not impose an arbitrary 1,000-result ceiling');
  const nativeBooks = Array.from({ length: 1205 }, (_, index) => ({
    id: index + 1, title: `ספר ${index + 1}`, bookId: `book-${index + 1}`,
    type: 'text', source: 'library', index: 0
  }));
  let nativeRequest;
  const rendered = [];
  const h = harness([
    'runtimeBackgroundActive', 'numericBookId', 'normalizeSearchText',
    'finderBookFolderKey', 'treeBookKey', 'referenceLocationKey',
    'dedupeFinderResults', 'normalizeBooks', 'finderResultKey',
    'publishFinderResults', 'searchBooks'
  ], {
    MIN_QUERY_LENGTH: 2,
    NATIVE_TITLE_MIN_QUERY_LENGTH: 3,
    SEARCH_LIMIT: 1000, NATIVE_TITLE_SEARCH_LIMIT: Number.MAX_SAFE_INTEGER,
    searchSequence: 0,
    runtimeGeneration: 0,
    activeResultIndex: -1,
    currentBooks: [],
    libraryTreeUnavailable: false,
    finderHostCall: async (_method, payload) => {
      nativeRequest = payload;
      return nativeBooks;
    },
    findReferenceBooks: async () => [
      { ...nativeBooks[0], index: 0, requestedReference: 'מקור א' },
      { ...nativeBooks[0], index: 44, requestedReference: 'מקור ב' }
    ],
    findPathBooks: async () => [
      { id: 9001, title: 'ספר שנמצא בתיקייה', bookId: 'path-book',
        type: 'text', source: 'library', index: 7, categoryPath: 'תיקייה' }
    ],
    enrichCategoryPathsBulk: async books => books,
    enrichVisibleBooks: async books => books,
    englishKeyboardToHebrew: () => null,
    setStatus() {},
    clearResults() {},
    renderResults(books) { h.currentBooks = books; rendered.push(books); }
  });

  await h.searchBooks('ספר');
  assert.equal(nativeRequest.query, 'ספר');
  assert.equal(nativeRequest.limit, Number.MAX_SAFE_INTEGER);
  assert.equal(h.currentBooks.length, 1207,
    'all 1,205 native results, one distinct reference position and one independent path result remain');
  assert.equal(h.currentBooks.filter(book => book.id === 1 && book.index === 0).length, 1,
    'an identical destination is deduplicated');
  assert.equal(h.currentBooks.filter(book => book.id === 1 && book.index === 44).length, 1,
    'a different position in the same book is preserved');
  assert.ok(h.currentBooks.some(book => book.bookId === 'path-book'),
    'independent folder/path search remains additive');
  assert.ok(rendered.length >= 1);
});


test('native title search keeps Otzaria minimum of three characters while independent path and reference searches still run at two', async () => {
  const calls = [];
  const h = harness([
    'runtimeBackgroundActive', 'numericBookId', 'normalizeSearchText',
    'finderBookFolderKey', 'treeBookKey', 'referenceLocationKey',
    'dedupeFinderResults', 'normalizeBooks', 'finderResultKey',
    'publishFinderResults', 'searchBooks'
  ], {
    MIN_QUERY_LENGTH: 2,
    NATIVE_TITLE_MIN_QUERY_LENGTH: 3,
    SEARCH_LIMIT: 1000, NATIVE_TITLE_SEARCH_LIMIT: Number.MAX_SAFE_INTEGER,
    searchSequence: 0, runtimeGeneration: 0, activeResultIndex: -1,
    currentBooks: [], libraryTreeUnavailable: false,
    finderHostCall: async (method, payload) => { calls.push({kind:'native',method,payload}); return []; },
    findReferenceBooks: async query => { calls.push({kind:'reference',query}); return []; },
    findPathBooks: async query => { calls.push({kind:'path',query}); return []; },
    enrichCategoryPathsBulk: async books => books,
    enrichVisibleBooks: async books => books,
    englishKeyboardToHebrew: () => null,
    setStatus() {}, clearResults() {}, renderResults(books) { h.currentBooks = books; }
  });
  await h.searchBooks('אב');
  assert.equal(calls.some(call => call.kind === 'native'), false);
  assert.ok(calls.some(call => call.kind === 'reference'));
  assert.ok(calls.some(call => call.kind === 'path'));
  calls.length = 0;
  await h.searchBooks('אבג');
  assert.equal(calls.filter(call => call.kind === 'native').length, 1);
});
