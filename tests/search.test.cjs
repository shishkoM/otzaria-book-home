'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const exposed = `
window.__searchTest = {
 searchInsideCard, loadBookBreakdown, focusCountedBook, returnToSearchResults,
 runContentSearch, openNativeContentSearch, nativeContentSearchHandoff, clearContentSearch, cancelActiveContentSearch, navigateContentSearchPage,
 resumeContentSearchPresentation, collectSearchQueryPage, newContentSearchOperation,
 queueContentSearchResults, waitForContentSearchRender, flushContentSearchRenderQueue,
 resetContentSearchRenderQueue, captureContentSearchChunkMeta, emptyContentSearchMeta,
 queueLatestContentStorage, ensureContentSearchReady, readContentSettingsFromForm,
 applyContentSettingsToForm, contentSearchPayload, renderContentBookCounts, uniqueWordPermutations, remapPermutationPayload, resolveCardBooksCanonical, handleComboboxNavigation, syncComboboxActiveOption,
 runRegexFullScanInSelectedBooks, createRegexSearchWorker, freezeContentSearchPayload, isAnyOrderUnsupported, normalizeBooks, addUniqueScopeValue,
 renderCards, renderInstalledPluginShortcuts, applyHiddenPluginVisibility, applyHomeSettings, homeSettingsDefaults,
 setHiddenPlugins(value) { hiddenPluginKeys = new Set(value); applyHiddenPluginVisibility(); },
 setCards(value, promise = null) { cards = value; cardsLoadPromise = promise; renderContentScope(); },
 get state() { return { operation: contentSearchOperation, sequence: contentSearchSequence,
  meta: contentSearchMeta, queue: contentSearchRenderQueue, waiters: contentSearchRenderWaiters,
  frame: contentSearchRenderFrame, nativeAnyOrderSupported, contentSettingsLoaded }; },
 ready() { contentSettingsLoaded = true; contentHistoryLoaded = true;
  contentSettingsReadyPromise = Promise.resolve(); contentHistoryReadyPromise = Promise.resolve();
  applyContentSettingsToForm(defaultContentSearchSettings); },
 hostVersion(value) { contentSearchHostVersion = value; },
 changeEarly(field) { contentSettingsChangedFields.add(field); contentSettingsRevision += 1; },
 setWorker(value) { contentSearchOperation.workers.add(value); },
 setHidden(value) { Object.defineProperty(document,'visibilityState',{value: value ? 'hidden' : 'visible', configurable: true}); }
};`;
function deferred() { let resolve, reject; const promise = new Promise((a,b) => {resolve=a;reject=b;}); return {promise,resolve,reject}; }
async function settle() { for(let i=0;i<20;i++) await Promise.resolve(); }
function result(index) { return {id:1, bookId:'book', book:'ספר', type:'text', source:'library', index, text:`תוצאה ${index}`, reference:`שורה ${index}`}; }
function setup(t, override = {}, { ready = true, manualFrames = false } = {}) {
 const dom = new JSDOM(html, {url:'https://book-home.test/',runScripts:'outside-only',pretendToBeVisual:true});
 const w = dom.window;
 w.HTMLElement.prototype.scrollIntoView = function() {};
 w.focus = () => {};
 w.console.warn = () => {};
 w.console.error = () => {};
 w.HTMLDialogElement.prototype.showModal = function() {this.open=true;};
 w.HTMLDialogElement.prototype.close = function() {this.open=false;};
 w.IntersectionObserver = class {observe(){} unobserve(){} disconnect(){}};
 const handlers = new Map(), calls = [], frames = new Map(); let frameId = 0;
 if(manualFrames) {
  w.requestAnimationFrame = cb => {const id=++frameId;frames.set(id,cb);return id;};
  w.cancelAnimationFrame = id => frames.delete(id);
 } else {
  w.requestAnimationFrame = cb => w.setTimeout(() => cb(w.performance.now()),0);
  w.cancelAnimationFrame = id => w.clearTimeout(id);
 }
 const sdk = {
  call(method,payload={}) {
   calls.push({method,payload});
   if(override[method]) return override[method](payload);
   if(method==='search.query') return {[Symbol.asyncIterator]: async function*(){
    for(let i=payload.offset;i<Math.min(payload.offset+payload.limit,10000);i+=10) {
     yield {results:Array.from({length:Math.min(10,payload.offset+payload.limit-i)},(_,j)=>result(i+j)),total:10000,offset:payload.offset,limit:payload.limit};
    }
   }};
   if(method==='search.getOptions') return Promise.resolve({});
   if(method==='storage.get') return Promise.resolve(null);
   if(method==='reader.openBook') return Promise.resolve(true);
   if(method==='reader.getCurrentState') return Promise.resolve({tabs:[]});
   if(method==='library.resolveCategoryPaths') return Promise.resolve({});
   return Promise.resolve([]);
  },
  on(name,cb){handlers.set(name,cb);}, ready:Promise.resolve()
 };
 w.Otzaria=sdk;
 w.eval(source.replace(/\}\)\(\);\s*$/,`${exposed}\n})();`));
 const api=w.__searchTest;
 if(ready) api.ready();
 t.after(()=>{void api.cancelActiveContentSearch();w.close();});
 return {w,api,calls,frames,handlers,query:value=>{w.document.getElementById('content-search').value=value;}, frame(){const first=frames.entries().next().value;if(first){frames.delete(first[0]);first[1](w.performance.now());}}, sdk};
}

test('10,000 hits request only the first page, bound DOM/cache, and refetch an evicted page', async t => {
 const h=setup(t); h.query('תוצאה');
 await h.api.runContentSearch();
 const requests=()=>h.calls.filter(c=>c.method==='search.query');
 assert.equal(requests().length,1);
 assert.equal(h.w.document.querySelectorAll('.content-result').length,100);
 assert.equal(h.api.state.operation.pageResults.length,100);
 for(let i=0;i<4;i++) await h.api.navigateContentSearchPage(1);
 assert.equal(requests().length,5);
 assert.equal(h.api.state.operation.pages.size,3);
 assert.equal(h.w.document.querySelectorAll('.content-result').length,100);
 for(let i=0;i<4;i++) await h.api.navigateContentSearchPage(-1);
 assert.equal(h.api.state.operation.pageOffset,0);
 assert.ok(requests().filter(c=>c.payload.offset===0).length===2,'evicted first page can be fetched again');
 assert.equal(h.api.state.meta.total,10000);
});

test('a partial final engine window is requested with its remaining limit', async t => {
 const h=setup(t);h.query('תוצאה');
 h.api.applyContentSettingsToForm({limit:180});
 await h.api.runContentSearch();
 // Set a valid late page without allocating the preceding 9,720 rows.
 h.api.state.operation.pageOffset=9720;
 h.api.state.meta.offset=9720;
 await h.api.navigateContentSearchPage(1);
 const last=h.calls.filter(c=>c.method==='search.query').at(-1).payload;
 assert.equal(last.offset,9900); assert.equal(last.limit,100);
 assert.equal(h.w.document.querySelectorAll('.content-result').length,100);
});

test('cancel immediately closes a pending next, releases render waiters and stops old publication', async t => {
 const next=deferred();let returned=0;
 const h=setup(t,{'search.query':()=>({[Symbol.asyncIterator](){return {next:()=>next.promise,return(){returned++;return new Promise(()=>{});}};}})});
 const op=h.api.newContentSearchOperation('one');op.pageSize=100;
 const pending=h.api.collectSearchQueryPage({query:'one',limit:100},op.sequence);
 h.api.queueContentSearchResults([result(1)],op.sequence);
 const rendered=h.api.waitForContentSearchRender(op.sequence);
 const oldSequence=op.sequence;
 await h.api.cancelActiveContentSearch();
 assert.equal(returned,1);assert.ok(h.api.state.sequence>oldSequence);
 await rendered;assert.equal(h.api.state.queue.length,0);assert.equal(h.api.state.waiters.length,0);
 next.resolve({done:false,value:{results:[result(2)]}});
 assert.equal((await pending).results.length,0);
 assert.equal(returned,1,'iterator is closed once despite finally and compatibility pointer');
});

test('cancel invalidates a search that has no registered iterator', async t => {
 const h=setup(t);const op=h.api.newContentSearchOperation('pending');let cancelled=0;
 h.api.setWorker({cancel(){cancelled++;}});
 const old=op.sequence;await h.api.cancelActiveContentSearch();
 assert.ok(h.api.state.sequence>old);assert.equal(cancelled,1);assert.equal(op.cancelled,true);
});

test('new input invalidates the stream before another search is submitted', async t => {
 const next=deferred();let returned=0;
 const h=setup(t,{'search.query':()=>({[Symbol.asyncIterator](){return {next:()=>next.promise,return(){returned++;return Promise.resolve({done:true});}};}})});
 h.query('old');const pending=h.api.runContentSearch();await settle();
 h.query('new');h.w.document.getElementById('content-search').dispatchEvent(new h.w.Event('input',{bubbles:true}));
 assert.equal(returned,1);
 next.resolve({done:false,value:{results:[result(1)],total:1}});await pending;
 assert.equal(h.w.document.querySelectorAll('.content-result').length,0);
});

test('rendering is frame-budgeted while the complete SDK page is consumed promptly', async t => {
 let reads=0;
 const h=setup(t,{'search.query':payload=>({[Symbol.asyncIterator]:async function*(){for(let i=0;i<100;i++){reads++;yield{results:[result(i)],total:100,limit:100,offset:0};}}})},{manualFrames:true});
 h.query('תוצאה');const search=h.api.runContentSearch();
 await new Promise(setImmediate);
 assert.equal(reads,100,'SDK consumed without waiting for rendering frames');
 assert.equal(h.api.state.queue.length,100);
 h.frame();assert.ok(h.w.document.querySelectorAll('.content-result').length<=12);
 while(h.frames.size) {h.frame();await settle();}
 await search;assert.equal(h.w.document.querySelectorAll('.content-result').length,100);
});

test('hide during queued render never strands a waiter and resume restores known results locally', async t => {
 const h=setup(t,{}, {manualFrames:true});h.query('תוצאה');
 const search=h.api.runContentSearch();for(let i=0;i<12;i++)await settle();
 h.frame();const before=h.calls.filter(c=>c.method==='search.query').length;
 h.api.setHidden(true);await h.api.cancelActiveContentSearch();await search;
 assert.equal(h.api.state.waiters.length,0);
 h.api.setHidden(false);const resume=h.api.resumeContentSearchPresentation();
 while(h.frames.size){h.frame();await settle();}await resume;
 assert.equal(h.w.document.querySelectorAll('.content-result').length,100);
 assert.equal(h.calls.filter(c=>c.method==='search.query').length,before);
});

test('native any-order exact returns zero without permutation fallback', async t => {
 const h=setup(t,{'search.query':()=>({[Symbol.asyncIterator]:async function*(){yield{results:[],total:0,limit:100,offset:0};}})});
 h.api.hostVersion('0.9.98.1');h.api.applyContentSettingsToForm({mode:'exact',anyOrder:true});h.query('אחד שני');
 await h.api.runContentSearch();
 const requests=h.calls.filter(c=>c.method==='search.query');
 assert.equal(requests.length,1);assert.equal(requests[0].payload.anyOrder,true);
 assert.equal(h.api.state.nativeAnyOrderSupported,true);
});

test('a transient native any-order failure does not start permutations', async t => {
 const h=setup(t,{'search.query':()=>({[Symbol.asyncIterator]:async function*(){throw new Error('error.timeout');}})});
 h.api.hostVersion('0.9.98.1');h.api.applyContentSettingsToForm({mode:'advanced',anyOrder:true});h.query('אחד שני');
 await h.api.runContentSearch();
 assert.equal(h.calls.filter(c=>c.method==='search.query').length,1);
 assert.equal(h.api.state.nativeAnyOrderSupported,null);
});

test('known older any-order host uses bounded permutations and shares immutable opening context', async t => {
 const h=setup(t,{'search.query':payload=>({[Symbol.asyncIterator]:async function*(){yield{results:[result(payload.query==='אחד שני'?1:3),result(payload.query==='אחד שני'?2:4)],total:2,limit:payload.limit,offset:0};}})});
 h.api.hostVersion('0.9.98');h.api.applyContentSettingsToForm({mode:'exact',anyOrder:true});h.query('אחד שני');
 await h.api.runContentSearch();
 const requests=h.calls.filter(c=>c.method==='search.query');
 assert.equal(requests.length,2);assert.ok(requests.every(c=>!c.payload.anyOrder));
 const rows=h.api.state.operation.localResults;
 assert.equal(rows[0].openSearchPayload,rows[1].openSearchPayload);
 assert.ok(Object.isFrozen(rows[0].openSearchPayload));
 assert.notEqual(rows[0].openSearchPayload,rows[2].openSearchPayload);
});

test('null totals remain unknown instead of becoming zero', t => {
 const h=setup(t);const meta=h.api.emptyContentSearchMeta();
 h.api.captureContentSearchChunkMeta({total:null,groupCount:null,results:[]},{target:meta});
 assert.equal(meta.total,null);assert.equal(meta.groupCount,null);
});

test('changed index counts restart visibly at page one', async t => {
 let changed=false;
 const h=setup(t,{'search.query':payload=>({[Symbol.asyncIterator]:async function*(){yield{results:Array.from({length:100},(_,i)=>result(payload.offset+i)),total:changed?11000:10000,offset:payload.offset,limit:100};}})});
 h.query('תוצאה');await h.api.runContentSearch();changed=true;
 await h.api.navigateContentSearchPage(1);
 assert.equal(h.api.state.operation.pageOffset,0);
 assert.match(h.w.document.getElementById('content-search-status').textContent,/הספרייה השתנתה/);
});

test('slow settings storage keeps one active plus latest pending and recovers after failure', async t => {
 const writes=[];
 const h=setup(t,{'storage.set':payload=>{const d=deferred();writes.push({payload,...d});return d.promise;}});
 const first=h.api.queueLatestContentStorage('settings',{value:1});
 for(let value=2;value<=20;value++)void h.api.queueLatestContentStorage('settings',{value});
 assert.equal(writes.length,1);
 writes[0].reject(new Error('temporary'));await settle();
 assert.equal(writes.length,2);assert.equal(writes[1].payload.value.value,20);
 writes[1].resolve(true);await first;
 await h.api.queueLatestContentStorage('settings',{value:20});assert.equal(writes.length,2);
});

test('lazy initialization shares requests, preserves early edits and loads other saved preferences', async t => {
 const storage=deferred();let optionCalls=0;
 const h=setup(t,{'storage.get':()=>storage.promise,'search.getOptions':()=>{optionCalls++;return Promise.resolve({});}}, {ready:false});
 const first=h.api.ensureContentSearchReady();const second=h.api.ensureContentSearchReady();assert.equal(first,second);
 h.w.document.getElementById('content-distance').value='3';h.api.changeEarly('distance');
 storage.resolve({mode:'advanced',distance:5,order:'generation',limit:150});await first;
 const actual=h.api.readContentSettingsFromForm();
 assert.equal(actual.distance,3);assert.equal(actual.order,'generation');assert.equal(actual.limit,150);assert.equal(optionCalls,1);
});

test('combobox arrows update two options, reuse initialized nodes and honor disabled/Home/End/Enter', t => {
 const h=setup(t);const doc=h.w.document,container=doc.createElement('div'),input=doc.createElement('input');
 doc.body.append(input,container);
 for(let i=0;i<20;i++){const b=doc.createElement('button');container.append(b);}
 h.api.syncComboboxActiveOption(input,container,0,'test');
 let writes=0,clicked=0;
 for(const b of container.children){const original=b.setAttribute.bind(b);b.setAttribute=(...a)=>{writes++;original(...a);};b.addEventListener('click',()=>clicked++);}
 const nav=key=>({key,isComposing:false,preventDefault(){}});
 let state=h.api.handleComboboxNavigation(nav('ArrowDown'),input,container,0,'test');
 assert.equal(state.index,1);assert.equal(writes,2);
 container.lastElementChild.disabled=true;
 state=h.api.handleComboboxNavigation(nav('End'),input,container,state.index,'test');assert.equal(state.index,18);
 h.api.handleComboboxNavigation(nav('Enter'),input,container,state.index,'test');assert.equal(clicked,1);
 state=h.api.handleComboboxNavigation(nav('Home'),input,container,state.index,'test');assert.equal(state.index,0);
 state=h.api.handleComboboxNavigation(nav('Escape'),input,container,state.index,'test');assert.equal(state.index,-1);
 assert.equal(input.hasAttribute('aria-activedescendant'),false);
});

test('a write enqueued between loop completion and finalizer is not stranded', async t => {
 const gate=deferred(),writes=[];
 const h=setup(t,{'storage.set':payload=>{writes.push(payload);return writes.length===1?gate.promise:Promise.resolve(true);}});
 const receipt=h.api.queueLatestContentStorage('settings',{value:1});
 gate.promise.then(()=>h.api.queueLatestContentStorage('settings',{value:2}));
 gate.resolve(true);await receipt;await settle();
 assert.deepEqual(writes.map(write=>write.value.value),[1,2]);
});

test('failed next page restores the current page and leaves a working retry', async t => {
 let fail=true;
 const h=setup(t,{'search.query':payload=>({[Symbol.asyncIterator]:async function*(){
  if(payload.offset===100&&fail)throw Error('temporary');
  yield{results:Array.from({length:100},(_,i)=>result(payload.offset+i)),total:1000,limit:100,offset:payload.offset};
 }})});h.query('תוצאה');await h.api.runContentSearch();
 await h.api.navigateContentSearchPage(1);
 assert.equal(h.api.state.operation.pageOffset,0);assert.equal(h.api.state.operation.pageComplete,true);
 assert.equal(h.w.document.querySelectorAll('.content-result').length,100);
 assert.equal(h.w.document.getElementById('content-search-load-more').disabled,false);
 fail=false;await h.api.navigateContentSearchPage(1);assert.equal(h.api.state.operation.pageOffset,100);
});

test('a failed restart after index change is handled and old results are explicitly labelled', async t => {
 let round=0;
 const h=setup(t,{'search.query':payload=>({[Symbol.asyncIterator]:async function*(){
  if(++round===3)throw Error('restart failed');
  yield{results:Array.from({length:100},(_,i)=>result(payload.offset+i)),total:round===1?1000:1001,limit:100,offset:payload.offset};
 }})});h.query('תוצאה');await h.api.runContentSearch();await h.api.navigateContentSearchPage(1);
 assert.match(h.w.document.getElementById('content-search-status').textContent,/התוצאות המוצגות ישנות/);
 assert.equal(h.api.state.operation.pageComplete,false);
});

test('unchanged totals with repeated neighboring hits trigger a visible fresh session', async t => {
 const h=setup(t,{'search.query':payload=>({[Symbol.asyncIterator]:async function*(){
  const offset=payload.offset===100?99:payload.offset;
  yield{results:Array.from({length:100},(_,i)=>result(offset+i)),total:1000,limit:100,offset:payload.offset};
 }})});h.query('תוצאה');await h.api.runContentSearch();await h.api.navigateContentSearchPage(1);
 assert.equal(h.api.state.operation.pageOffset,0);
 assert.match(h.w.document.getElementById('content-search-status').textContent,/הספרייה השתנתה/);
});

test('canonical scope cancellation prevents later batches and title fallback without changing explicit opens', async t => {
 const gate=deferred();let current=true;
 const h=setup(t,{'library.resolveBooks':()=>gate.promise});
 const books=Array.from({length:200},(_,i)=>({id:i+1,title:`Book ${i+1}`,bookId:`book${i+1}`,type:'text'}));
 const pending=h.api.resolveCardBooksCanonical(books,{isCurrent:()=>current});
 current=false;gate.resolve([]);await pending;
 assert.equal(h.calls.filter(c=>c.method==='library.resolveBooks').length,1);
 assert.equal(h.calls.filter(c=>c.method==='library.findBooks').length,0);
});

test('duplicate words retain permutations with different per-word alternatives', t => {
 const h=setup(t);const words=['word','word'];
 const orders=h.api.uniqueWordPermutations(words);assert.equal(orders.length,2);
 const base={query:'word word',alternativeWords:{0:['other']}};
 const payloads=orders.map(order=>h.api.remapPermutationPayload(base,words,order));
 assert.equal(payloads[0].alternativeWords[0][0],'other');
 assert.equal(payloads[1].alternativeWords[1][0],'other');
});

test('native handoff follows its narrower contract and preserves supported scope', t => {
 const h=setup(t);h.api.hostVersion('0.9.98.1');
 const payload={query:'term',mode:'advanced',order:'relevance',grouping:'sameSection',limit:100,offset:200,includeBookCounts:true,
  books:[{id:1}],authors:['author'],negativeQuery:'bad',distance:2,negativeDistance:2,proximityScope:'wordDistance',negativeProximityScope:'wordDistance'};
 const result=h.api.nativeContentSearchHandoff('term',payload,{mode:'advanced',regexEnabled:false,anyOrder:false});
 for(const key of ['query','order','grouping','limit','offset','includeBookCounts','negativeDistance','negativeProximityScope'])assert.equal(key in result.settings,false,key);
 assert.equal(result.settings.books[0].id,1);assert.equal(result.settings.negativeQuery,'bad');assert.equal(result.autoSearch,true);
 assert.throws(()=>h.api.nativeContentSearchHandoff('term',{...payload,negativeDistance:3},{mode:'advanced'}),/נפרדים/);
 h.api.hostVersion('0.9.98');assert.throws(()=>h.api.nativeContentSearchHandoff('term',payload,{mode:'advanced'}),/0.9.98.1/);
});

test('Regex handoff requires review and uses wrapped native syntax rather than unsupported trailing flags', t => {
 const h=setup(t);h.api.hostVersion('0.9.98.1');
 const result=h.api.nativeContentSearchHandoff('Ab.+',{mode:'advanced',options:{'חלק ממילה':true},books:[{id:1}]},{regexEnabled:true,regexCaseSensitive:false});
 assert.equal(result.query,'/Ab.+/');assert.equal(result.autoSearch,false);assert.equal(result.settings.mode,'exact');
 assert.equal(result.settings.books[0].id,1);assert.equal(result.settings.options,undefined);
});

test('actual hidden lifecycle closes streams and generation guards resume without restarting a search', async t => {
 const gate=deferred();let returned=0;
 const h=setup(t,{'search.query':()=>({[Symbol.asyncIterator](){return{next:()=>gate.promise,return(){returned++;return Promise.resolve({done:true});}};}})});
 h.query('תוצאה');const work=h.api.runContentSearch();await settle();
 h.api.setHidden(true);h.w.document.dispatchEvent(new h.w.Event('visibilitychange'));await work;
 assert.equal(returned,1);assert.equal(h.api.state.operation.cancelled,true);
 h.api.setHidden(false);h.w.document.dispatchEvent(new h.w.Event('visibilitychange'));await settle();
 assert.equal(h.calls.filter(c=>c.method==='search.query').length,1);
 gate.resolve({done:true});
});

test('closed advanced/count panels build no rows; unchanged words retain edited controls and alternatives', async t => {
 const h=setup(t);h.api.applyContentSettingsToForm({mode:'advanced'});h.query('אחד שני');
 const input=h.w.document.getElementById('content-search');input.dispatchEvent(new h.w.Event('input',{bubbles:true}));
 assert.equal(h.w.document.querySelectorAll('.content-word-card').length,0);
 h.w.document.getElementById('content-search-settings-button').click();await settle();
 assert.equal(h.w.document.querySelectorAll('#content-per-word-options .content-word-card').length,2);
 const alternatives=h.w.document.querySelector('#content-per-word-options input[type=text]');
 alternatives.value='חלופה';alternatives.dispatchEvent(new h.w.Event('change',{bubbles:true}));
 h.query('אחד  שני');input.dispatchEvent(new h.w.Event('input',{bubbles:true}));
 assert.equal(h.w.document.querySelector('#content-per-word-options input[type=text]'),alternatives);
 assert.equal(h.api.contentSearchPayload('אחד  שני').alternativeWords[0][0],'חלופה');
 h.api.captureContentSearchChunkMeta({bookCounts:[{bookId:'b',title:'ספר',count:7}]});h.api.renderContentBookCounts();
 assert.equal(h.w.document.querySelector('#content-book-counts-list').children.length,0);
 const details=h.w.document.getElementById('content-book-counts-panel');
 const toggled=new Promise(resolve=>details.addEventListener('toggle',resolve,{once:true}));
 details.open=true;await toggled;
 assert.equal(h.w.document.querySelectorAll('.content-search-book-count-row').length,1);
});


test('library-wide Hebrew Regex uses native index, preserves zero results and omits incompatible settings', async t => {
 const h=setup(t,{'search.query':payload=>({[Symbol.asyncIterator]:async function*(){
  yield {results:[],total:0,limit:payload.limit,offset:payload.offset};
 }})});
 h.w.document.getElementById('content-regex-enabled').checked=true;
 h.query('/שלו[םמ]/'); await h.api.runContentSearch();
 const queries=h.calls.filter(c=>c.method==='search.query');
 assert.equal(queries.length,1); assert.equal(queries[0].payload.query,'/שלו[םמ]/');
 assert.equal(queries[0].payload.regex,true); assert.equal(queries[0].payload.mode,'exact');
 assert.equal(queries[0].payload.order,'catalogue'); assert.ok(!('grouping' in queries[0].payload));
 assert.match(h.w.document.getElementById('content-search-status').textContent,/לא נמצאו/);
});

test('native Regex results render and paginate without local Worker', async t => {
 const h=setup(t); h.w.document.getElementById('content-regex-enabled').checked=true;
 h.query('שלום.*'); await h.api.runContentSearch();
 assert.equal(h.api.state.operation.pageResults.length,100);
 assert.equal(h.calls.filter(c=>c.method==='search.query')[0].payload.regex,true);
 await h.api.navigateContentSearchPage(1);
 assert.equal(h.calls.filter(c=>c.method==='search.query').at(-1).payload.offset,100);
});

test('SDK wrapped chunks are rendered; malformed chunks fail visibly', async t => {
 let malformed=false;
 const h=setup(t,{'search.query':payload=>({[Symbol.asyncIterator]:async function*(){
  yield malformed ? {unexpected:true} : {success:true,data:{results:[result(1)],total:1,limit:payload.limit,offset:0}};
 }})});
 h.query('שלום'); await h.api.runContentSearch();
 assert.equal(h.api.state.operation.pageResults.length,1);
 malformed=true; h.query('תורה'); await h.api.runContentSearch();
 assert.match(h.w.document.getElementById('content-search-status').textContent,/החיפוש נכשל/);
});

test('file origin Worker uses a same-origin blob and revokes it on cancellation', async t => {
 const h=setup(t); const w=h.w; let received,revoked=0,terminated=0;
 Object.defineProperty(w.document,'baseURI',{value:'file:///C:/plugins/book-home/index.html'});
 w.eval(require('node:fs').readFileSync(require('node:path').join(__dirname,'..','regex-worker.js'),'utf8'));
 w.URL.createObjectURL=blob=>{assert.ok(blob instanceof w.Blob);return 'blob:null/test';};
 w.URL.revokeObjectURL=url=>{assert.equal(url,'blob:null/test');revoked++;};
 w.Worker=class{constructor(url){received=url;} postMessage(message){queueMicrotask(()=>this.onmessage({data:{id:message.id,result:true}}));} terminate(){terminated++;}};
 const op=h.api.newContentSearchOperation('שלום');
 const owner=h.api.createRegexSearchWorker('שלום',false,op.sequence);
 await owner.ready; assert.equal(received,'blob:null/test');
 owner.cancel(); assert.equal(revoked,1); assert.equal(terminated,1);
});

test('saved card scope survives loading and missing cards never widen to the library', async t => {
 const h=setup(t);
 h.api.applyContentSettingsToForm({scope:{cardId:'wanted'}});
 assert.equal(h.api.readContentSettingsFromForm().scope.cardId,'wanted');
 assert.throws(()=>h.api.contentSearchPayload('שלום'),/הכרטיס שנבחר/);
 h.query('שלום'); await h.api.runContentSearch();
 assert.equal(h.calls.filter(c=>c.method==='search.query').length,0);
 assert.match(h.w.document.getElementById('content-search-status').textContent,/הכרטיס שנבחר/);
});

test('selected card waits for load, searches stable UID, and never writes cards as a side effect', async t => {
 const gate=deferred();
 const h=setup(t,{'library.getBookMetadata':({bookUid})=>Promise.resolve({bookUid,title:'ספר',type:'text'})});
 h.api.setCards([],gate.promise);
 h.api.applyContentSettingsToForm({scope:{cardId:'wanted'}});
 h.query('שלום');const running=h.api.runContentSearch();await settle();
 assert.equal(h.calls.filter(c=>c.method==='search.query').length,0);
 h.api.setCards([{id:'wanted',name:'כרטיס',books:[{bookUid:'stable-uid',title:'ספר',type:'text'}]}],gate.promise);
 gate.resolve();await running;
 const query=h.calls.find(c=>c.method==='search.query');
 assert.equal(query.payload.books[0].bookUid,'stable-uid');
 assert.equal(h.calls.filter(c=>c.method==='storage.set'&&c.payload.key==='home_page_cards_v1').length,0);
});

test('UID-only finder and distinct scope identities are retained',t=>{
 const h=setup(t);
 assert.equal(h.api.normalizeBooks([{bookUid:'a',title:'ספר'}]).length,1);
 h.api.addUniqueScopeValue('books',{bookUid:'a',title:'ספר'});
 h.api.addUniqueScopeValue('books',{bookUid:'b',title:'ספר'});
 assert.equal(h.api.contentSearchPayload('שלום').books.length,2);
 assert.equal(h.api.contentSearchPayload('שלום').books[1].bookUid,'b');
});

test('invalid numeric form settings cannot block Enter or send fractional parameters', async t => {
 const h=setup(t);
 h.api.applyContentSettingsToForm({mode:'advanced',wordMatchMode:'atLeast'});
 const d=h.w.document;
 d.getElementById('content-limit').value='1000';
 d.getElementById('content-word-count').value='2.9';
 d.getElementById('content-distance').value='5.7';
 h.query('שלום עולם');
 assert.equal(d.getElementById('content-search-form').noValidate,true);
 await h.api.runContentSearch();
 const p=h.calls.find(c=>c.method==='search.query').payload;
 assert.equal(p.limit,200);assert.equal(p.wordMatchCount,2);assert.equal(p.distance,5);
});

test('native Regex uses the selected scope without reading whole books',async t=>{
 const h=setup(t);
 h.api.applyContentSettingsToForm({regexEnabled:true,scope:{books:[{bookUid:'selected',title:'ספר'}]}});
 h.query('שלו[םמ]');await h.api.runContentSearch();
 const p=h.calls.find(c=>c.method==='search.query').payload;
 assert.equal(p.regex,true);assert.equal(p.books[0].bookUid,'selected');
 assert.equal(h.calls.filter(c=>c.method==='library.getBookContent').length,0);
});

test('external-only selected scope fails explicitly instead of sending a title or broad query',async t=>{
 const h=setup(t);
 h.api.applyContentSettingsToForm({scope:{books:[{external:{provider:'hebrewbooks',id:123},title:'ספר'}]}});
 h.query('שלום');await h.api.runContentSearch();
 assert.equal(h.calls.filter(c=>c.method==='search.query').length,0);
 assert.match(h.w.document.getElementById('content-search-status').textContent,/זהות תקפה/);
});

test('card and plugin plus controls keep distinct ownership across every render order',t=>{
 const h=setup(t), d=h.w.document;
 const cardPlus=d.getElementById('add-card'), pluginPlus=d.getElementById('show-hidden-plugins');
 const cardWrap=d.getElementById('add-card-wrap'), pluginWrap=d.getElementById('show-hidden-plugins-wrap');
 const verify=(hidden)=> {
  assert.equal(d.querySelectorAll('#add-card').length,1);
  assert.equal(d.querySelectorAll('#show-hidden-plugins').length,1);
  assert.equal(cardPlus.parentElement,cardWrap);
  assert.equal(pluginPlus.parentElement,pluginWrap);
  assert.equal(cardWrap.parentElement.id,'card-shortcuts');
  assert.equal(pluginWrap.parentElement.id,'plugin-shortcuts');
  assert.equal(cardWrap.classList.contains('hidden'),false);
  assert.equal(pluginWrap.classList.contains('hidden'),!hidden);
 };
 h.api.renderCards();
 h.api.renderInstalledPluginShortcuts([{pluginId:'first',name:'First plugin'}]);
 verify(false);
 h.api.setHiddenPlugins(['id:first']);verify(false);
 h.api.applyHomeSettings({...h.api.homeSettingsDefaults,showAll:false});verify(true);
 h.api.renderCards();verify(true);
 h.api.renderInstalledPluginShortcuts([{pluginId:'first',name:'First plugin'}]);verify(true);
 h.api.setHiddenPlugins([]);verify(false);
 h.api.renderCards();verify(false);
});

test('actual registered native plus handler opens further home tabs and direct UI button uses the same API', async t => {
 const h=setup(t, {'plugin.openSelf': () => Promise.resolve({success:true,data:true})});
 h.api.applyHomeSettings(h.api.homeSettingsDefaults);
 const event=h.handlers.get('plugin.page_opened');
 assert.equal(typeof event,'function');
 event({source:'newTabButton'});
 assert.equal(h.calls.filter(c=>c.method==='plugin.openSelf').length,0);
 event({source:'newTabButton'});
 event({source:'newTabButton'});
 assert.equal(h.calls.filter(c=>c.method==='plugin.openSelf').length,2);
 event({param:{source:'book-home-new-instance'}});
 h.w.document.getElementById('open-new-home').click();
 assert.equal(h.calls.filter(c=>c.method==='plugin.openSelf').length,3);
 await settle();
});

test('distance in exact mode survives direct handoff, including any word order', t=>{
 const h=setup(t);
 h.api.applyContentSettingsToForm({mode:'exact',distance:7,anyOrder:true});
 h.query('שבת קודש');
 const p=h.api.contentSearchPayload('שבת קודש');
 assert.equal(p.distance,7);
 const native=h.api.nativeContentSearchHandoff(p.query,p,h.api.readContentSettingsFromForm());
 assert.equal(native.settings.distance,7);
 assert.equal(native.settings.anyOrder,true);
});

test('positive and negative words retain their own settings across edits and saved searches',async t=>{
 const storage=new Map();
 const h=setup(t,{'storage.get':({key})=>storage.get(key),'storage.set':({key,value})=>{storage.set(key,value);return true;}});
 const d=h.w.document;
 const input=(el,value)=>{el.value=value;el.dispatchEvent(new h.w.Event('input',{bubbles:true}));};
 h.query('שַׁבָּת קודש');
 h.api.applyContentSettingsToForm({mode:'advanced',negativeQuery:'ערב שבת',scope:{authors:['מחבר']},
   optionsByMode:{advanced:{'קידומות':true,'סיומות':true}}});
 d.querySelector('#content-search-settings-button').click(); await settle();
 assert.equal(d.querySelectorAll('#content-per-word-options .content-word-card').length,2);
 const chips=[...d.querySelectorAll('#content-per-word-options .content-word-card:first-child .content-option-chip')];
 chips.find(c=>c.textContent==='קידומות').click();
 input(d.querySelector('#content-per-word-options input[type=text]'),'מועד, חג, חג');
 input(d.querySelector('#content-per-word-options input[type=number]'),'3');
 input(d.querySelector('#content-negative-per-word-options input[type=text]'),'ליל');
 input(d.querySelector('#content-search'),'יום שַׁבָּת קודש');
 const query=d.querySelector('#content-search').value;
 const parsed=h.api.contentSearchPayload(query);
 assert.equal(parsed.alternativeWords[1].join(','),'מועד,חג');
 assert.equal(parsed.customSpacing['1-2'],'3');
 assert.equal(parsed.negativeAlternativeWords[0][0],'ליל');
 const override=Object.values(parsed.wordOptions)[0];
 assert.equal(override['קידומות'],false);
 assert.equal(override['סיומות'],true);
 d.querySelector('#content-save-name').value='פעם שנייה';
 d.querySelector('#content-save-query').click();await settle();
 assert.equal(d.querySelectorAll('#content-saved-list .content-history-query').length,1);
 d.querySelector('#content-reset-settings').click();h.query('חדש');
 d.querySelector('#content-saved-list .content-history-query').click();
 assert.equal(d.querySelector('#content-search').value,query);
 assert.deepEqual(JSON.parse(JSON.stringify(h.api.contentSearchPayload(query))), JSON.parse(JSON.stringify(parsed)));
 assert.equal(h.calls.filter(c=>c.method==='search.query').length,0);
 input(d.querySelector('#content-search'),'יום שַׁבָּת של קודש');
 assert.equal(h.api.contentSearchPayload('יום שַׁבָּת של קודש').customSpacing,undefined);
});

test('a named scope changes only the book selection, failed storage writes do not publish a preset', async t=>{
 let fail=false;
 const h=setup(t,{'storage.set':()=>!fail});
 const d=h.w.document;
 h.api.applyContentSettingsToForm({scope:{books:[{bookUid:'a',title:'ספר'}]}});
 d.querySelector('#content-save-name').value='ספר שלי';
 d.querySelector('#content-save-scope').click();await settle();
 h.query('מילה אחרת');
 h.api.applyContentSettingsToForm({mode:'fuzzy',distance:2});
 d.querySelector('#content-saved-list .content-history-query').click();
 const p=h.api.contentSearchPayload('מילה אחרת');
 assert.equal(p.books[0].bookUid,'a');assert.equal(p.mode,'fuzzy');assert.equal(p.distance,2);
 assert.equal(d.querySelector('#content-search').value,'מילה אחרת');
 fail=true;
 d.querySelector('#content-save-query').click();await settle();
 assert.match(d.querySelector('#content-saved-status').textContent,/נכשלה/);
 assert.equal(d.querySelectorAll('#content-saved-list .content-history-query').length,1);
});

test('preview preserves niqqud, quotes and alternatives and opens the selected merged location only',async t=>{
 const hit={...result(18),text:'שַׁבָּת <b>מועד</b> רמב״ם<br>קודש',mergedCount:2,
  merged:[{bookUid:'other-uid',book:'מקור אחר',index:71,reference:'פרק ב'}]};
 const h=setup(t,{'search.query':()=>({[Symbol.asyncIterator]:async function*(){yield {results:[hit],total:2,groupCount:1};}})});
 const d=h.w.document;
 h.query('שבת רמב"ם');
 h.api.applyContentSettingsToForm({mode:'advanced',grouping:'identicalText'});
 d.querySelector('#content-search-settings-button').click();await settle();
 const alt=d.querySelector('#content-per-word-options input[type=text]');
 alt.value='מועד';alt.dispatchEvent(new h.w.Event('input',{bubbles:true}));
 await h.api.runContentSearch();
 const marks=[...d.querySelectorAll('.content-result-snippet .content-search-highlight')];
 assert.deepEqual(marks.map(x=>x.textContent),['שַׁבָּת','מועד','רמב״ם']);
 d.querySelector('.search-preview-trigger').click();
 assert.equal(d.querySelector('#content-preview').open,true);
 assert.equal(h.calls.filter(c=>c.method==='reader.openBook').length,0);
 d.querySelector('.search-place').click();await settle();
 const open=h.calls.filter(c=>c.method==='reader.openBook');
 assert.equal(open.length,1);assert.equal(open[0].payload.index,71);
 assert.equal(open[0].payload.bookUid,'other-uid');assert.equal(open[0].payload.searchQuery,'שבת רמב"ם');
});

test('on-demand counts use the submitted scope, book drill-down and return preserve the page',async t=>{
 const h=setup(t,{'search.query':p=>({[Symbol.asyncIterator]:async function*(){
   if(p.includeBookCounts){yield {results:[],total:300,bookCounts:[{title:'ספר אחד',bookUid:'a',count:7},{title:'ספר שני',bookUid:'b',count:1}]};return;}
   if(p.books){yield {results:[result(71)],total:1};return;}
   yield {results:[result(p.offset)],total:300,offset:p.offset,limit:p.limit};
 }})});
 const d=h.w.document;
 h.api.applyContentSettingsToForm({scope:{authors:['מחבר']}});
 h.query('שבת');await h.api.runContentSearch();await h.api.navigateContentSearchPage(1);
 h.api.applyContentSettingsToForm({scope:{authors:['אחר']}});
 await h.api.loadBookBreakdown();
 const filter=d.querySelector('#content-filter-counts');
 filter.value='שֵׁנִי';filter.dispatchEvent(new h.w.Event('input'));
 assert.equal(d.querySelectorAll('.content-search-book-count-row').length,1);
 await h.api.focusCountedBook(h.api.state.meta.bookCounts[1]);
 const requests=()=>h.calls.filter(c=>c.method==='search.query');
 assert.equal(requests().at(-2).payload.limit,1);
 assert.equal(requests().at(-1).payload.books[0].bookUid,'b');
 assert.equal(requests().at(-1).payload.authors[0],'מחבר');
 assert.equal(h.api.state.operation.pageResults[0].index,71);
 await h.api.returnToSearchResults();
 assert.equal(requests().length,4);assert.equal(h.api.state.operation.pageOffset,100);
 assert.equal(h.api.state.operation.pageResults[0].index,100);assert.equal(filter.value,'שֵׁנִי');
 assert.equal(h.api.readContentSettingsFromForm().scope.authors[0],'אחר');
});

test('stop closes a blocked search and late replies never repaint',async t=>{
 const next=deferred();let closed=0;
 const h=setup(t,{'search.query':()=>({[Symbol.asyncIterator](){return {next:()=>next.promise,return(){closed++;return Promise.resolve({done:true});}};}})});
 h.query('ממתין');const work=h.api.runContentSearch();await settle();
 h.w.document.querySelector('#content-stop').click();await work;
 next.resolve({done:false,value:{results:[result(12)]}});await settle();
 assert.equal(closed,1);assert.equal(h.w.document.querySelectorAll('.content-result').length,0);
 assert.match(h.w.document.querySelector('#content-search-status').textContent,/נעצר/);
});

test('same-name card actions replace manual books, retain filters and wait for explicit submission', async t=>{
 const first=deferred();
 let held=false;
 const h=setup(t,{'library.getBookMetadata':({bookUid})=>{
   if(held && bookUid==='one') return first.promise;
   return Promise.resolve({bookUid,type:'text',title:'ספר'});
 }});
 const book=bookUid=>({bookUid,type:'text',title:'ספר'});
 h.api.setCards([{id:'A',name:'שיעור',books:[book('one'),book('two')]},
   {id:'B',name:'שיעור',books:[book('two'),book('three')]}]);
 h.api.applyContentSettingsToForm({scope:{authors:['רש״י'],books:[book('four')]}});
 const d=h.w.document;
 const searches=()=>h.calls.filter(c=>c.method==='search.query');
 h.query('שלום');
 await h.api.searchInsideCard('A');
 assert.equal(d.activeElement.id,'content-search');
 assert.equal(d.activeElement.value,'שלום');
 assert.equal(searches().length,0);
 await h.api.runContentSearch();
 assert.equal(searches().at(-1).payload.books.map(b=>b.bookUid).join(),'one,two');
 assert.equal(searches().at(-1).payload.authors[0],'רש״י');
 held=true;
 const stale=h.api.runContentSearch();
 await settle();
 await h.api.searchInsideCard('B');
 first.resolve(book('one'));
 await stale;
 await h.api.runContentSearch();
 assert.equal(searches().length,2);
 assert.equal(searches().at(-1).payload.books.map(b=>b.bookUid).join(),'two,three');
 h.w.localStorage.setItem('home_page_cards_v1','[]');
 await h.api.runContentSearch();
 assert.equal(searches().length,2);
 assert.equal(h.calls.filter(c=>c.method==='reader.openBook'||(c.method==='storage.set'&&c.payload.key==='home_page_cards_v1')).length,0);
});
