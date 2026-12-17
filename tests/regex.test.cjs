'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Worker } = require('node:worker_threads');
const workerSource = fs.readFileSync(path.join(__dirname,'..','regex-worker.js'),'utf8');
const scriptSource = fs.readFileSync(path.join(__dirname,'..','script.js'),'utf8');
function sourceFunction(name) {
 const start=new RegExp(`^  (?:async )?function ${name}\\(`,'m').exec(scriptSource).index;
 return scriptSource.slice(start,scriptSource.indexOf('\n  }',start)+4);
}
function syncWorker(pattern,caseSensitive=false) {
 const responses=[];
 const sandbox={self:{postMessage:value=>responses.push(value)}};vm.createContext(sandbox);vm.runInContext(workerSource,sandbox);
 const request=data=>{sandbox.self.onmessage({data});const reply=responses.pop();if(reply.error)throw Error(reply.error);return reply.result;};
 request({type:'init',id:1,pattern,caseSensitive});
 return {scan:(text,limit=100)=>request({type:'scan',id:2,text,limit}),filter:texts=>request({type:'filter',id:3,texts})};
}

test('Regex matches across the 5,000-character retrieval boundary and across lines',()=>{
 const text='x'.repeat(4998)+'אב\nגד\nסוף';
 const matches=syncWorker('אב\\nגד').scan(text).matches;
 assert.equal(matches.length,1);assert.equal(matches[0].offset,4998);assert.equal(matches[0].index,0);
 assert.equal(matches[0].continuesToNextLine,true);
 assert.equal(matches[0].endIndex,1);
 assert.match(matches[0].text,/אב\nגד$/);
 const long=syncWorker('a[\\s\\S]*z').scan('a\n'+'x'.repeat(2000)+'z').matches[0];
 assert.equal(long.text.length,700);
 assert.equal(syncWorker('סוף$').scan(text).matches[0].index,2);
});

test('Unicode zero-length matches advance code points, include actual EOF and terminate',()=>{
 const rows=syncWorker('(?:)').scan('א😀ב').matches;
 assert.deepEqual(Array.from(rows,row=>row.offset),[0,1,3,4]);
 assert.equal(syncWorker('$').scan('line\n').matches.at(-1).index,1);
});

test('case sensitivity, multiple hits per line, repeated candidate matcher and result cap',()=>{
 assert.equal(syncWorker('ABC',true).scan('abc ABC').matches.length,1);
 assert.equal(syncWorker('ABC').scan('abc ABC').matches.length,2);
 const worker=syncWorker('א');
 assert.equal(worker.filter(['א','א']).length,2,'global lastIndex is reset for every candidate');
 const capped=worker.scan('א א א',2);
 assert.equal(capped.matches.length,2);assert.equal(capped.truncated,true);
 assert.equal(worker.scan('א א',2).truncated,false,'an exact result limit is not falsely truncated');
});

test('invalid Regex is rejected inside the Worker',()=>{
 assert.throws(()=>syncWorker('['),/regular expression/i);
});

test('production Worker owner terminates catastrophic Regex on its timeout without blocking UI',async t=>{
 const activeWorkers=new Set();let terminated=0,heartbeat=0;
 class BrowserWorker {
  constructor(){
   this.worker=new Worker(`const {parentPort}=require('node:worker_threads');global.self={postMessage:data=>parentPort.postMessage(data)};${workerSource}\nparentPort.on('message',data=>self.onmessage({data}));`,{eval:true});
   this.worker.on('message',data=>this.onmessage?.({data}));
   this.worker.on('error',error=>this.onerror?.({error,preventDefault(){}}));
   t.after(()=>this.worker.terminate());
  }
  postMessage(data){this.worker.postMessage(data);}
  terminate(){terminated++;void this.worker.terminate();}
 }
 const context={Worker:BrowserWorker,URL,document:{baseURI:'https://book-home.test/'},setTimeout,clearTimeout,
  contentSearchOperation:{workers:activeWorkers},isCurrentContentSearch:()=>true,REGEX_WORKER_TIMEOUT_MS:50};
 vm.createContext(context);vm.runInContext(sourceFunction('createRegexSearchWorker'),context);
 const owner=context.createRegexSearchWorker('(a+)+$',false,1);await owner.ready;
 const timer=setInterval(()=>heartbeat++,5);t.after(()=>clearInterval(timer));
 await assert.rejects(owner.call('scan',{text:'a'.repeat(25000)+'!',limit:1}),/time budget/);
 assert.equal(terminated,1);assert.equal(activeWorkers.size,0);assert.ok(heartbeat>1,'UI timer continues while worker is busy');
});

test('full-book fallback respects the exact final RPC budget and skips artificial EOF',async()=>{
 const calls=[],workerCalls=[];
 const context={
  REGEX_MAX_CHARS_PER_BOOK:12001,REGEX_MAX_TOTAL_CHARS:20000,REGEX_MAX_BOOKS:8,REGEX_MAX_RESULTS:500,REGEX_TOTAL_BUDGET_MS:20000,
  isCurrentContentSearch:()=>true,awaitContentSearchTask:promise=>promise,Date,Map,numericBookId:value=>Number.isFinite(Number(value))?Number(value):null,
  contentSearchResultKey:row=>JSON.stringify(row),unwrapHostResponse:value=>value,cards:[],
  window:{Otzaria:{call:async(method,payload)=>{calls.push(payload);return 'x'.repeat(payload.limit);}}}
 };
 vm.createContext(context);vm.runInContext(sourceFunction('runRegexFullScanInSelectedBooks'),context);
 const worker={call:async(...args)=>{workerCalls.push(args);return{matches:[],truncated:false};}};
 const scanned=await context.runRegexFullScanInSelectedBooks('$',worker,{scope:{books:[{id:1,title:'book'}]}},1,Date.now());
 assert.deepEqual(calls.map(c=>c.limit),[5000,5000,2001,1]);
 assert.equal(workerCalls.length,0,'cut prefixes never reach a matcher that could create false EOF matches');
 assert.equal(scanned.truncated,true);assert.equal(scanned.skippedBooks,1);
});

test('cancel while content RPC is pending starts no later content requests or worker tasks',async()=>{
 let resolve,current=true,calls=0,workerCalls=0;
 const pending=new Promise(r=>resolve=r);
 const context={
  REGEX_MAX_CHARS_PER_BOOK:12001,REGEX_MAX_TOTAL_CHARS:20000,REGEX_MAX_BOOKS:8,REGEX_MAX_RESULTS:500,REGEX_TOTAL_BUDGET_MS:20000,
  isCurrentContentSearch:()=>current,awaitContentSearchTask:promise=>promise,Date,Map,numericBookId:value=>Number(value),contentSearchResultKey:JSON.stringify,unwrapHostResponse:value=>value,cards:[],
  window:{Otzaria:{call:()=>{calls++;return pending;}}}
 };
 vm.createContext(context);vm.runInContext(sourceFunction('runRegexFullScanInSelectedBooks'),context);
 const work=context.runRegexFullScanInSelectedBooks('x',{call:()=>{workerCalls++;}},{scope:{books:[{id:1},{id:2}]}},1,Date.now());
 current=false;resolve('abc');await work;
 assert.equal(calls,1);assert.equal(workerCalls,0);
});

test('a selected-book scan does not bypass intersecting author/category/era/base/facet scope',async()=>{
 let rpcCalls=0;
 const context={cards:[],window:{Otzaria:{call(){rpcCalls++;}}}};
 vm.createContext(context);vm.runInContext(sourceFunction('runRegexFullScanInSelectedBooks'),context);
 for(const filter of [{authors:['excluded']},{categories:['/other']},{eras:['era']},{baseBooksOnly:true}]) {
  const actual=await context.runRegexFullScanInSelectedBooks('term',{}, {scope:{books:[{id:1}],...filter}},1,Date.now());
  assert.equal(actual,null);
 }
 assert.equal(await context.runRegexFullScanInSelectedBooks('term',{}, {scope:{books:[{id:1}]},facets:'/other'},1,Date.now()),null);
 assert.equal(rpcCalls,0);
});

test('one MiB Regex boundary verifies EOF, never matches a cut suffix and can continue',async()=>{
 const max=1024*1024;
 for(const query of ['needle','needle$']) {
  const lengths=[max-1,max,max+1,64], calls=[], workerLengths=[];
  const context={
   REGEX_MAX_CHARS_PER_BOOK:max, REGEX_MAX_TOTAL_CHARS:2*max, REGEX_MAX_BOOKS:3, REGEX_MAX_RESULTS:500, REGEX_TOTAL_BUDGET_MS:20000,
   isCurrentContentSearch:()=>true,awaitContentSearchTask:p=>p,Date,Map,numericBookId:Number,
   contentSearchResultKey:JSON.stringify,unwrapHostResponse:v=>v,cards:[],
   window:{Otzaria:{call:async(method,p)=>{
    assert.equal(method,'library.getBookContent');
    calls.push(p);
    return texts[p.id].slice(p.offset,p.offset+p.limit);
   }}}
  };
  const texts=lengths.map(n=>'x'.repeat(Math.min(n,max)-6)+'needle'+(n>max?'!':''));
  vm.createContext(context);
  vm.runInContext(sourceFunction('runRegexFullScanInSelectedBooks'),context);
  const engine=syncWorker(query,true);
  const worker={call:async(method,p)=>{workerLengths.push(p.text.length);return engine.scan(p.text);}};
  const progress={},settings={scope:{books:lengths.map((n,id)=>({id,bookUid:'uid'+id,title:'book'+id}))}};
  const scan=()=>context.runRegexFullScanInSelectedBooks(query,worker,settings,1,Date.now(),null,progress);
  let result=await scan();
  assert.deepEqual([result.scanned,result.skippedBooks,result.remaining,result.found.length],[2,0,2,2]);
  result=await scan();
  assert.deepEqual([result.scanned,result.skippedBooks,result.remaining,result.found.length],[3,1,0,3]);
  assert.deepEqual(workerLengths,[max-1,max,64]);
  assert.deepEqual(calls.filter(p=>p.offset===max).map(p=>[p.id,p.limit]),[[1,1],[2,1]]);
 }
});
