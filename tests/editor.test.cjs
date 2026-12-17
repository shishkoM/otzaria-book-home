'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'script.js'), 'utf8');

function productionFunction(name) {
  const match = source.match(new RegExp(`^  (?:async )?function ${name}\\([\\s\\S]*?^  }`, 'm'));
  assert.ok(match, `Production function ${name} exists`);
  return match[0];
}

function fixture(names, declarations, extras = {}) {
  const context = vm.createContext({
    console: { warn() {}, error() {} }, Promise, Map, Set, Date, JSON,
    setTimeout, clearTimeout, document: { visibilityState: 'visible' },
    pluginSuspended: false, ...extras
  });
  vm.runInContext(`${declarations}\n${names.map(productionFunction).join('\n')}\n`, context);
  return { context, run: (code) => vm.runInContext(code, context) };
}

const turn = () => new Promise((resolve) => setImmediate(resolve));
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function clock() {
  let now = 0, serial = 0;
  const timers = new Map();
  return {
    setTimeout(fn, delay) { const id = ++serial; timers.set(id, { fn, at: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    tick(ms) {
      const end = now + ms;
      while (true) {
        const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at;
        timers.delete(next[0]);
        next[1].fn();
      }
      now = end;
    },
    get size() { return timers.size; }
  };
}

test('dirty state serializes a slow true ACK and converges to a later false', async () => {
  const requests = [];
  const f = fixture(['setHostUnsavedChanges'], `
    let unsavedChangesState = false, desiredUnsavedChangesState = false;
    let unsavedChangesRequest = null, unsavedChangesRetryTimer = null, unsavedChangesRetryAttempts = 0;
    const unwrapHostResponse = (value) => value;
  `, { window: { Otzaria: { call(method, payload) { const request = deferred(); requests.push({ method, payload, ...request }); return request.promise; } } } });
  for (let index = 0; index < 20; index += 1) f.run('setHostUnsavedChanges(true)');
  await turn();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].payload.hasChanges, true);
  const settled = f.run('setHostUnsavedChanges(false)');
  assert.equal(requests.length, 1, 'false waits for the active ACK');
  requests[0].resolve({});
  await turn();
  assert.equal(requests.length, 2);
  assert.equal(requests[1].payload.hasChanges, false);
  requests[1].resolve({});
  await settled;
  assert.equal(f.run('unsavedChangesState'), false);
  assert.equal(f.run('unsavedChangesRequest'), null);
});

function recoveryFixture() {
  const time = clock();
  const writes = [];
  let clones = 0;
  const f = fixture([
    'cardEditorDraftSignature', 'captureCardEditorDraft', 'writeCardRecoveryList',
    'clearCardRecoveryTimers', 'refreshCardEditorUnsavedState', 'flushCardEditorRecovery',
    'persistCardEditorRecovery', 'stashCurrentCardDraft', 'persistSuspendedCardDrafts'
  ], `
    const CARD_EDITOR_DRAFTS_KEY = 'drafts', CARD_EDITOR_DRAFT_LIMIT = 20;
    const CARD_EDITOR_DRAFT_MAX_BYTES = 2 * 1024 * 1024;
    const CARD_EDITOR_RECOVERY_DELAY_MS = 250, CARD_EDITOR_RECOVERY_MAX_WAIT_MS = 1000;
    let cardRecoveryTimer = null, cardRecoveryMaxTimer = null, cardRecoveryPending = false;
    let lastCardRecoverySerialized = null, currentCardDraftId = 'draft-1', editingCardId = null, editorOriginalCard = null;
    let editingCardBooks = [{ id: 1, type: 'text', title: 'ספר', positions: [{ index: 0 }] }];
    let editingCardLayoutRules = [], suspendedCardDrafts = [];
    const cardEditor = { open: true }, cardName = { value: 'baseline' };
    const cardConflictDefault = { value: 'ask' }, cardLinks = { value: '' }, cardBookSearch = { value: '' };
    const cardEditorTitle = { textContent: 'כרטיס חדש' };
    let dirty = false, lastError = null;
    const setHostUnsavedChanges = (value) => { dirty = value; };
    const reportCardRecoveryError = (error) => { lastError = error; };
    const updateCardDraftNotice = () => {};
    let cardEditorBaselineSignature = cardEditorDraftSignature(captureCardEditorDraft());
  `.replace('    let cardEditorBaselineSignature = cardEditorDraftSignature(captureCardEditorDraft());', '    let cardEditorBaselineSignature = null;'), {
    setTimeout: time.setTimeout, clearTimeout: time.clearTimeout,
    cloneData(value) { clones += 1; return JSON.parse(JSON.stringify(value)); },
    sessionStorage: { setItem(key, value) { writes.push({ key, value }); } }
  });
  f.run('cardEditorBaselineSignature = cardEditorDraftSignature(captureCardEditorDraft())');
  clones = 0;
  return { ...f, time, writes, get clones() { return clones; } };
}

test('one input burst takes one recovery snapshot, bounded by the 1000 ms max wait', () => {
  const f = recoveryFixture();
  for (let index = 0; index < 5; index += 1) {
    f.run(`cardName.value = 'edit-${index}'; persistCardEditorRecovery()`);
    assert.equal(f.run('dirty'), true);
    if (index < 4) f.time.tick(200);
  }
  assert.equal(f.clones, 0, 'no per-keystroke book clone');
  assert.equal(f.writes.length, 0);
  f.time.tick(200);
  assert.equal(f.clones, 1);
  assert.equal(f.writes.length, 1);
  assert.equal(f.time.size, 0);
  assert.equal(JSON.parse(f.writes[0].value)[0].name, 'edit-4');
  f.run("cardName.value = 'baseline'; persistCardEditorRecovery()");
  f.time.tick(250);
  assert.equal(f.run('dirty'), false, 'an exact undo clears dirty at the bounded flush');
});

test('synchronous recovery flush cancels timers and preserves older data on quota or limit error', () => {
  const f = recoveryFixture();
  f.run("cardName.value = 'saved draft'; persistCardEditorRecovery(); flushCardEditorRecovery()");
  assert.equal(f.writes.length, 1);
  assert.equal(f.time.size, 0);
  f.context.sessionStorage.setItem = () => { const error = new Error('quota'); error.name = 'QuotaExceededError'; throw error; };
  assert.equal(f.run("cardName.value = 'not yet backed up'; flushCardEditorRecovery()"), false);
  assert.equal(f.writes.length, 1, 'previous local draft is not deleted');
  assert.equal(f.run('lastError.name'), 'QuotaExceededError');
  f.run('suspendedCardDrafts = Array.from({length: 20}, (_, i) => ({draftId: `other-${i}`, books: []}))');
  assert.equal(f.run('stashCurrentCardDraft()'), false);
  assert.equal(f.run('suspendedCardDrafts.length'), 20, 'no oldest-draft eviction');
});

function deferredCardStorage(requests) {
  const values = new Map();
  return { async call(method, payload) {
    if (method === 'storage.list') return [...values.keys()];
    if (method === 'storage.remove') return values.delete(payload.key);
    if (method === 'storage.get') return values.get(payload.key);
    assert.equal(method, 'storage.set');
    if (payload.key === 'cards') {
      const request = deferred();
      requests.push({ payload, ...request });
      await request.promise;
    }
    values.set(payload.key,payload.value);
    return true;
  } };
}

test('card saves bound retained snapshots and never acknowledge a discarded explicit state', async () => {
  const requests = [], localWrites = [];
  const f = fixture(['saveCards', 'writeCardsSnapshot', 'persistCardState', 'withCardWriteClaim', 'cardStorageKey', 'sameCardContent', 'checkCardRecovery'], `
    let activeCardsSave = null, pendingCardsSave = null, cardsSaveRevision = 0, loadedCardsLocalSnapshot = null;
    let cardsFutureStorageBlocked = false, cards = [{id: 'a', name: 'one'}];
    const CARDS_STORAGE_KEY = 'cards';
    const CARDS_SCHEMA_VERSION = 3, cardsDataQuarantined = false, cardTrash = [];
    let cardBaseline = { sdkKey: null, localKey: null };
    const readCardCopies = async () => ({ ...cardBaseline, updatedAt: 0, raw: loadedCardsLocalSnapshot });
    const showCardReadWarning = () => {};
    const unwrapHostResponse = (value) => value;
  `, {
    crypto: require('node:crypto').webcrypto, window: { Otzaria: deferredCardStorage(requests) },
    localStorage: { getItem() { return localWrites.length ? JSON.stringify(localWrites.at(-1)) : null; }, setItem(key, value) { localWrites.push(JSON.parse(value)); } }
  });
  const first = f.run('saveCards()');
  const second = f.run("cards[0].name = 'two'; saveCards()");
  const same = f.run('saveCards()');
  assert.equal(second, same, 'identical queued snapshots share their precise receipt');
  await assert.rejects(f.run("cards[0].name = 'three'; saveCards()"), { code: 'CARD_SAVE_BUSY' });
  await turn();
  assert.equal(requests.length, 1);
  assert.equal(f.run('activeCardsSave.serialized.includes("one")'), true);
  assert.equal(f.run('pendingCardsSave.serialized.includes("two")'), true);
  f.run("cards[0].name = 'mutated-after-capture'");
  requests[0].resolve(true);
  const receipt1 = await first;
  await turn();
  assert.equal(receipt1.revision, 1);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].payload.value.cards[0].name, 'two', 'queued snapshot cannot observe later live mutations');
  requests[1].resolve(true);
  const receipt2 = await second;
  assert.equal(receipt2.revision, 2);
  assert.equal(f.run('activeCardsSave'), null);
  assert.deepEqual(localWrites.map((value) => value.cards[0].name), ['one', 'two']);
});

test('failed older dual-store save cannot roll back a newer queued state, and queue survives failure', async () => {
  const requests = [];
  const f = fixture(['saveCards', 'writeCardsSnapshot', 'persistCardState', 'withCardWriteClaim', 'cardStorageKey', 'sameCardContent', 'checkCardRecovery'], `
    let activeCardsSave = null, pendingCardsSave = null, cardsSaveRevision = 0, loadedCardsLocalSnapshot = null;
    let cardsFutureStorageBlocked = false, cards = [{id: 'a', name: 'one'}];
    const CARDS_STORAGE_KEY = 'cards';
    const CARDS_SCHEMA_VERSION = 3, cardsDataQuarantined = false, cardTrash = [];
    let cardBaseline = { sdkKey: null, localKey: null };
    const readCardCopies = async () => ({ ...cardBaseline, updatedAt: 0, raw: loadedCardsLocalSnapshot });
    const showCardReadWarning = () => {};
    const unwrapHostResponse = (value) => value;
  `, {
    crypto: require('node:crypto').webcrypto, window: { Otzaria: deferredCardStorage(requests) },
    localStorage: { getItem() { return null; }, setItem() { throw new Error('local unavailable'); } }
  });
  const first = f.run('saveCards()');
  const firstFailure = assert.rejects(first, (error) => error.rollbackAllowed === false);
  const second = f.run("cards[0].name = 'two'; saveCards()");
  await turn();
  requests[0].reject(new Error('SDK unavailable'));
  await firstFailure;
  await turn();
  assert.equal(requests.length, 2);
  requests[1].resolve(true);
  assert.equal((await second).sdkSaved, true);
  f.run('cardsFutureStorageBlocked = true');
  await assert.rejects(f.run('saveCards()'), /newer schema/);
  assert.equal(requests.length, 2);
});

function tocFixture(call) {
  return fixture([
    'editorCancelledError', 'editorWorkIsCurrent', 'cancelEditorBackgroundWork',
    'normalizeEditorTocEntries', 'editorTocCacheKey', 'readEditorTocCache', 'cacheEditorToc',
    'pumpEditorTocQueue', 'requestEditorToc', 'loadEditorToc'
  ], `
    const EDITOR_TOC_CACHE_LIMIT = 40, EDITOR_TOC_CACHE_MAX_BYTES = 2 * 1024 * 1024;
    const EDITOR_TOC_CACHE_TTL_MS = 5 * 60 * 1000, EDITOR_TOC_MAX_CONCURRENT = 2, EDITOR_TOC_MAX_QUEUED = 16;
    const editorTocCache = new Map(), editorTocInFlight = new Map(), editorTocQueue = [];
    let editorTocCacheBytes = 0, editorTocActive = 0, editorBackgroundGeneration = 0;
    let cardPreviewRequestId = 0, cardSearchSequence = 0, cardSuggestionTimer = null, unsavedChangesRetryTimer = null;
    const editorBookIdentity = (book) => ({id: book.id, type: book.type, source: book.source});
    const unwrapHostResponse = (value) => value;
    const editorLibraryCall = (method, book) => window.Otzaria.call(method, book);
    const book = {id: 1, bookId: 'book-one', type: 'text'};
  `, { window: { Otzaria: { call } } });
}

test('TOC requests deduplicate and alternative contents remain lazy', async () => {
  const calls = [];
  const f = tocFixture((method, payload) => { const request = deferred(); calls.push({ method, payload, ...request }); return request.promise; });
  const first = f.run('loadEditorToc(book)');
  const second = f.run('loadEditorToc(book)');
  assert.equal(first, second);
  await turn();
  assert.equal(calls.length, 1);
  calls[0].resolve([{ text: 'chapter', index: 3 }]);
  await turn();
  assert.equal(calls[1].method, 'library.listBookAltStructures');
  calls[1].resolve([{ key: 'weekly', heTitle: 'פרשות' }]);
  const entries = await first;
  assert.equal(entries.length, 2);
  assert.equal(entries[1].isAlternative, true);
  assert.equal(calls.length, 2, 'no alternative TOC fetched merely to render a choice');
  await f.run('loadEditorToc(book)');
  assert.equal(calls.length, 2, 'completed result is cached');
  const alt = f.run("requestEditorToc(book, 'weekly')");
  await turn();
  assert.equal(calls[2].method, 'library.getBookAltToc');
  calls[2].resolve([{ text: 'section', index: 12 }]);
  assert.equal((await alt)[0].index, 12);
});

test('cancelled TOC cannot chain another RPC or overwrite a later request', async () => {
  const calls = [];
  const f = tocFixture((method) => { const request = deferred(); calls.push({ method, ...request }); return request.promise; });
  const old = f.run('loadEditorToc(book)');
  const oldFailure = assert.rejects(old, { name: 'AbortError' });
  await turn();
  f.run('cancelEditorBackgroundWork()');
  const next = f.run('loadEditorToc(book)');
  await turn();
  assert.equal(calls.length, 2);
  calls[0].resolve([{ index: 1 }]);
  await oldFailure;
  assert.equal(calls.length, 2, 'old regular TOC does not start structures discovery');
  assert.equal(f.run('editorTocInFlight.size'), 1);
  calls[1].resolve([{ index: 2 }]);
  await turn();
  calls[2].resolve([]);
  assert.equal((await next)[0].index, 2);
  assert.equal(f.run('editorTocCache.size'), 1);
});

test('TOC failure is retryable and cache evicts by explicit entry and byte budgets', async () => {
  let calls = 0;
  const f = tocFixture(() => { calls += 1; return Promise.reject(new Error('temporary')); });
  await assert.rejects(f.run('loadEditorToc(book)'), /temporary/);
  await turn();
  await assert.rejects(f.run('loadEditorToc(book)'), /temporary/);
  assert.equal(calls, 2);
  f.run('for (let i = 0; i < 50; i++) cacheEditorToc(`book-${i}`, [{index: i}])');
  assert.equal(f.run('editorTocCache.size'), 40);
  assert.equal(f.run("editorTocCache.has('book-0')"), false);
  assert.equal(f.run('editorTocCacheBytes <= EDITOR_TOC_CACHE_MAX_BYTES'), true);
  f.run("cacheEditorToc('oversize', [{text: 'x'.repeat(2 * 1024 * 1024)}])");
  assert.equal(f.run("editorTocCache.has('oversize')"), false);
  f.run("editorTocCache.get('book-10').createdAt = 0");
  assert.equal(f.run("readEditorTocCache('book-10')"), null, 'expired data is not reused');
});

test('TOC work has two active chains and at most sixteen queued chains', async () => {
  const calls = [];
  const f = tocFixture((method) => { const request = deferred(); calls.push({method,...request}); return request.promise; });
  const requests = Array.from({length:20}, (_, index) => f.run(`loadEditorToc({id:${index},bookId:'book-${index}',type:'text'})`));
  const settled = Promise.allSettled(requests);
  await turn();
  assert.equal(calls.length, 2);
  assert.equal(f.run('editorTocActive'), 2);
  assert.equal(f.run('editorTocQueue.length'), 16);
  f.run('cancelEditorBackgroundWork()');
  calls.forEach((call) => call.resolve([]));
  const results = await settled;
  assert.equal(results.filter((result) => result.status === 'rejected').length, 20);
  assert.equal(calls.length, 2, 'cancellation starts no queued host work');
});

test('layout rules keep their book identities after reorder/delete and partial editing', () => {
  const f = fixture(['normalizeEditingCardLayoutRules', 'remapEditingCardLayoutRules', 'moveEditorBook'], `
    const a = {id: 'a'}, b = {id: 'b'}, c = {id: 'c'};
    let editingCardBooks = [a,b,c], editingCardLayoutRules = [{mode:'side',bookIndexes:[0,2]}];
    const renderEditorBooks = () => {};
  `);
  f.run('moveEditorBook(a, 2)');
  assert.equal(f.run('JSON.stringify(editingCardLayoutRules[0].bookIndexes)'), '[1,2]');
  assert.equal(f.run('editingCardBooks[editingCardLayoutRules[0].bookIndexes[1]].id'), 'a');
  f.run('const previousBooks = [...editingCardBooks]; editingCardBooks.splice(1,1); remapEditingCardLayoutRules(previousBooks); normalizeEditingCardLayoutRules()');
  assert.equal(f.run('editingCardLayoutRules.length'), 1, 'incomplete side group remains editable');
  assert.equal(f.run('JSON.stringify(editingCardLayoutRules[0].bookIndexes)'), '[1]');
  assert.equal(f.run('editingCardBooks[1].id'), 'a');
});

test('adding books or positions over the live budget is atomic and preserves current data', () => {
  const f = fixture(['appendEditorBooksWithinLimits'], `
    const CARD_MAX_BOOKS = 2, CARD_MAX_POSITIONS_PER_BOOK = 2;
    let editingCardBooks = [{id: 1, positions: [{index: 0}]}];
    const sameCardBook = (a,b) => a.id === b.id;
    const sanitizeCardBook = (book) => JSON.parse(JSON.stringify(book));
  `);
  assert.throws(() => f.run('appendEditorBooksWithinLimits([{id:1,positions:[{index:1},{index:2}]}])'), /2/);
  assert.equal(f.run('editingCardBooks[0].positions.length'), 1);
  assert.throws(() => f.run('appendEditorBooksWithinLimits([{id:2,positions:[{index:0}]},{id:3,positions:[{index:0}]}])'), /2/);
  assert.equal(f.run('editingCardBooks.length'), 1);
  assert.equal(f.run('appendEditorBooksWithinLimits([{id:1,positions:[{index:1}]},{id:2,positions:[{index:0}]}])'), 2);
  assert.equal(f.run('editingCardBooks.length'), 2);
});

test('stale card suggestions cannot begin metadata fan-out after a delayed title response', async () => {
  const title = deferred();
  let enrichments = 0;
  const f = fixture(['searchBooksForCard'], `
    const MIN_QUERY_LENGTH = 2;
    let cardSearchSequence = 0, editorBackgroundGeneration = 0;
    const cardEditor = {open:true};
    const editorWorkIsCurrent = (generation) => generation === editorBackgroundGeneration;
    const hideCardSuggestions = () => {};
    const normalizeBooks = (books) => books;
    let cardSuggestionMatches = [], activeCardBookResultIndex = -1;
    const sanitizeCardBook = (book) => book, setCardStatus = () => {}, renderCardSuggestions = () => {};
  `, {
    callHostWithRetry() { return title.promise; },
    enrichVisibleBooks(books) { enrichments += 1; return Promise.resolve(books); }
  });
  const old = f.run("searchBooksForCard('query one')");
  f.run('cardSearchSequence += 1');
  title.resolve([{id:1,title:'old'}]);
  assert.equal((await old).length, 0);
  assert.equal(enrichments, 0);
  assert.equal(f.run('cardSuggestionMatches.length'), 0);
});

test('host retry checks cancellation before starting another speculative RPC', async () => {
  const time = clock();
  let calls = 0;
  const f = fixture(['callHostWithRetry', 'editorCancelledError'], `
    const HOST_RETRY_DELAYS_MS = [80,220,500];
    const unwrapHostResponse = (value) => value;
    const hostErrorDetails = () => ({retryable:true,code:'error.timeout'});
    let current = true;
  `, {
    setTimeout: time.setTimeout, clearTimeout: time.clearTimeout,
    window: { Otzaria: { call() { calls += 1; return Promise.reject(new Error('timeout')); } } }
  });
  const request = f.run("callHostWithRetry('library.findBooks',{}, {isCurrent:()=>current})");
  const rejected = assert.rejects(request, {name:'AbortError'});
  await turn();
  f.run('current = false');
  time.tick(80);
  await rejected;
  assert.equal(calls, 1);
});

test('preview uses the exact edition, fixed text line zero and PDF page one', () => {
  const f = fixture(['sanitizeCardBook','previewCardBook','cardPositionIndex','sameCardBook',
    'normalizeCardExternalIdentity','addToolbarBookToEditor','numericBookId'], `
    const CARD_IDENTITY_TEXT_LIMIT=2000, CARD_MAX_POSITIONS_PER_BOOK=2, CARD_MAX_BOOKS=2;
    const CARD_BOOK_TYPES=new Set(['text','pdf']);
    let editingCardBooks=[];
    const renderEditorBooks=()=>{},persistCardEditorRecovery=()=>{},toolbarBookLocationText=()=>'',setCardStatus=()=>{};
    const stripSearchDisplayMarkup=value=>value;
    const hit={bookUid:'a',book:'Title',reference:'Line',type:'text',source:'library',index:0};
    const book=previewCardBook(hit);
  `);
  assert.equal(f.run('book.positions[0].index'),0);
  assert.equal(f.run('book.positions[0].ref'),'Line');
  assert.equal(f.run("previewCardBook({...hit,type:'pdf',index:1}).index"),1);
  assert.equal(f.run('previewCardBook({...hit,index:null})'),null);
  assert.equal(f.run("previewCardBook({...hit,bookUid:''})"),null);
  assert.ok(f.run('addToolbarBookToEditor(book)'));
  assert.ok(!f.run('addToolbarBookToEditor(book)'));
  assert.ok(f.run("addToolbarBookToEditor({...book,bookUid:'b'})"));
  assert.ok(f.run('addToolbarBookToEditor(previewCardBook({...hit,index:4}))'));
  assert.ok(!f.run('addToolbarBookToEditor(previewCardBook({...hit,index:5}))'));
  assert.ok(!f.run("addToolbarBookToEditor({...book,bookUid:'c'})"));
  assert.equal(f.run('editingCardBooks.map(b=>b.positions.map(p=>p.index).join(",")).join("|")'),'0,4|0');
  assert.ok(f.run("editingCardBooks=[{...book,positionMode:'last'}];addToolbarBookToEditor(book)"));
  assert.equal(f.run('editingCardBooks.map(b=>b.positionMode).join()'),'last,fixed');
});

test('preview checks the exact line before requesting neighbours and bounds their display', () => {
  const f = fixture(['verifiedPreviewLine','compactContextText'],'');
  assert.ok(f.run("verifiedPreviewLine('שַׁבָּת','שבת')"));
  assert.ok(f.run("verifiedPreviewLine('זכור את יום','יום השבת','השבת לקדשו')"));
  assert.ok(!f.run("verifiedPreviewLine('שבת שבת','שבת')"));
  assert.ok(!f.run("verifiedPreviewLine('יום','השבת','השבת לקדשו')"));
  assert.ok(!f.run("verifiedPreviewLine('','')"));
  assert.equal(f.run("compactContextText('a'.repeat(1000)+'b',true).slice(-1)"),'b');
  assert.equal(f.run("compactContextText('a'.repeat(1000),false).length"),481);
});
