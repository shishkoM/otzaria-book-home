'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'..','script.js'),'utf8');
function fn(name) {
  const match = new RegExp('^  (?:async )?function '+name+'\\(', 'm').exec(source);
  assert.ok(match, name);
  return source.slice(match.index, source.indexOf('\n  }',match.index)+4);
}
const names = ['bookResolutionIdentity','mergeCanonicalBookIdentity','matchesBookIdentity',
 'resolveBookBatches','resolveCardBooksCanonical','numericBookId','normalizeCardExternalIdentity','sanitizeCardBook','sameCardBook',
 'sanitizeCardLayoutRules','remapCardLayoutRules','selectCardBooks','cardLayoutProblem','sanitizeCard','sanitizeCardWithDiagnostics',
 'matchOpenBooksToEntries','cardBookOpenPayload','cardPositionIndex','cardReaderBook','readCardReaderState',
 'cardLocationMatches','cardActiveSlot','waitForCardReader','sendCardReaderRequest','activateCardLocation',
 'openCardSideCompanion','cardOpeningUnits','cardLastReadIndex','openCard'];
const book = (id,index=0,extra={}) => ({id,bookUid:'uid-'+id,bookId:'book-'+id,title:'Book '+id,type:'text',source:'library',index,positions:[{index}],positionMode:'fixed',...extra});
const rule=(a,b)=>({mode:'side',bookIndexes:[a,b]});
const card=(books,rules=[],extra={})=>({id:'card',name:'Test',books,layoutRules:rules,conflictDefault:'move',...extra});
function setup({tabs=[],active=-1,history=[],delay=2,failSide=false,neverConfirm=false}={}) {
  tabs=tabs.map(panes=>panes.map(b=>({...b})));
  let pending=null,activePane=0,maxPending=0,historyReads=0;
  const calls=[];
  const current=()=>tabs[active]?.[activePane]||null;
  const status={textContent:''};
  function row(b){return b?{id:b.id,bookUid:b.bookUid,bookId:b.bookId,book:b.title,type:b.type,source:b.source,index:b.index,tabId:'tab-'+b.id+'-'+b.index}:{toolId:'book-home',isSelf:true,index:0};}
  function state(){
    const b=current();
    return {currentId:b?.id,bookUid:b?.bookUid,currentBook:b?.title,currentBookId:b?.bookId,currentType:b?.type,currentSource:b?.source,currentIndex:b?.index??0,currentTabId:b?'tab-'+b.id+'-'+b.index:null,
      openTabs:tabs.map((p,i)=>row(p[i===active?activePane:0]))};
  }
  function enqueue(action) {assert.equal(pending,null,'no overlapping reader mutations');pending={action,remaining:delay};maxPending=Math.max(maxPending,1);}
  const sdk={async call(method,payload) {
    calls.push({method,payload});
    if(method==='library.resolveBooks'){
      assert.ok(payload.items.length<=100);
      return {success:true,data:payload.items.map(item=>{
        assert.ok(!('bookUid' in item));
        return book(item.id,0,{type:item.type,source:item.source});
      })};
    }
    if(method==='reader.getCurrentState'){
      if(pending&&!neverConfirm&&--pending.remaining<=0){const p=pending;pending=null;p.action();}
      return {success:true,data:state()};
    }
    if(method==='history.list'){historyReads++;return {success:true,data:history};}
    if(method==='reader.activateTab'){enqueue(()=>{active=payload.index;activePane=0;});return true;}
    if(method==='reader.openBook'){
      const id=Number(payload.bookUid?.slice(4)??payload.id), index=payload.index;
      const incoming=book(id,index,{type:payload.type||history.find(b=>b.id===id)?.type||'text'});
      enqueue(()=>{
        if(payload.openInSidePane&&!failSide&&tabs[active]?.length===1){
          tabs[active].push(incoming);activePane=1;return;
        }
        for(let i=0;i<tabs.length;i++)for(let j=0;j<tabs[i].length;j++){
          const existing=tabs[i][j];
          if(existing.id===id&&(existing.index===index||payload.navigateToPositionIfReused)){
            if(payload.navigateToPositionIfReused)existing.index=index;
            active=i;activePane=j;return;
          }
        }
        tabs.push([incoming]);active=tabs.length-1;activePane=0;
      });return true;
    }
    throw Error('Unexpected method '+method);
  }};
  const ctx={window:{Otzaria:sdk}, console:{warn(){},log(){}},cardsStatus:status,
    runtimeGeneration:0,runtimeBackgroundActive:()=>true,activeCardOpenIds:new Set(),openingBookId:null,pendingCardOpenResume:null,
    CARD_OPEN_CONFIRM_ATTEMPTS:6,CARD_OPEN_CONFIRM_DELAY_MS:0,CARD_OPEN_HISTORY_LIMIT:1000,
    CARD_BOOK_TYPES:new Set(['text','pdf','epub','docx','external']),CARD_IDENTITY_TEXT_LIMIT:2000,CARD_MAX_POSITIONS_PER_BOOK:50,CARD_MAX_BOOKS:200,
    CARD_RESOLVE_BATCH_SIZE:100, t:value=>value, cloneData:v=>JSON.parse(JSON.stringify(v)),
    unwrapHostResponse:r=>r?.success===true?r.data:r,
    hostErrorDetails:e=>({code:e?.code||'error'}),logCardEvent(){},setTimeout:f=>queueMicrotask(f),
    closeHomeAfterNavigation:async()=>true,
    askCardConflicts:async entries=>new Map(entries.map(e=>[e.entry,'skip']))};
  vm.createContext(ctx);vm.runInContext(names.map(fn).join('\n'),ctx);
  return {ctx,tabs,calls,status,get active(){return active;},get historyReads(){return historyReads;},get maxPending(){return maxPending;}};
}
const plain=value=>JSON.parse(JSON.stringify(value));
const layout=h=>h.tabs.map(p=>p.map(b=>[b.id,b.index]));
const opens=h=>h.calls.filter(c=>c.method==='reader.openBook').map(c=>[c.payload.bookUid,c.payload.index,!!c.payload.openInSidePane]);
test('two disjoint groups with delayed host acknowledgement retain exact companions and first tab focus',async()=>{
 const h=setup();
 const value=card([book(1,11),book(2,22),book(3,33),book(4,44)],[rule(0,1),rule(2,3)]);
 const before=plain(value);await h.ctx.openCard(value,null);
 assert.deepEqual(layout(h),[[[1,11],[2,22]],[[3,33],[4,44]]]);
 assert.deepEqual(opens(h),[['uid-1',11,false],['uid-2',22,true],['uid-3',33,false],['uid-4',44,true]]);
 assert.equal(h.active,0);assert.equal(h.maxPending,1);assert.deepEqual(value,before);
 assert.match(h.status.textContent,/נפתח\./);
});
test('last position uses open state and history before splitting, not zero or saved fixed location',async()=>{
 const h=setup({tabs:[[book(1,75)]],active:0,history:[book(2,91)]});
 await h.ctx.openCard(card([book(1,2,{positionMode:'last'}),book(2,3,{positionMode:'last'})],[rule(0,1)]),null);
 assert.deepEqual(layout(h),[[[1,75],[2,91]]]);assert.equal(h.historyReads,1);
 assert.deepEqual(opens(h),[['uid-2',91,true]]);
});
test('unknown last location is explicit and defaults to first valid location',async()=>{
 const h=setup();await h.ctx.openCard(card([book(1,42,{positionMode:'last'})]),null);
 assert.deepEqual(layout(h),[[[1,0]]]);assert.match(h.status.textContent,/לא נמצא מיקום אחרון/);
 assert.equal(h.ctx.cardPositionIndex({type:'pdf'},0),1);
});
test('additional positions open as ordinary tabs, not extra companions',async()=>{
 const h=setup();await h.ctx.openCard(card([book(1,10,{positions:[{index:10},{index:20}]}),book(2,30)],[rule(0,1)]),null);
 assert.deepEqual(layout(h),[[[1,10],[2,30]],[[1,20]]]);
 assert.equal(opens(h).filter(p=>p[2]).length,1);
});
test('selected books remap pairs and never attach unrelated books after filtering',()=>{
 const h=setup(), value=card([book(1),book(2),book(3),book(4)],[rule(0,1),rule(2,3)]);
 const selected=h.ctx.selectCardBooks(value,[1,2,3]);
 assert.deepEqual(plain(selected.books.map(b=>b.id)),[2,3,4]);
 assert.deepEqual(plain(selected.layoutRules),[rule(1,2)]);
 assert.deepEqual(value.layoutRules,[rule(0,1),rule(2,3)]);
});
test('invalid stored book does not shift a layout rule onto the wrong book',()=>{
 const h=setup(), value=card([book(1),null,book(3),book(4)],[rule(0,1),rule(2,3)]);
 const normalized=h.ctx.sanitizeCardWithDiagnostics(value);
 assert.equal(normalized.invalidBooks,1);
 assert.deepEqual(plain(normalized.card.layoutRules),[rule(1,2)]);
});
test('side fallback to ordinary tab is reported, never retried as another split',async()=>{
 const h=setup({failSide:true});await h.ctx.openCard(card([book(1,2),book(2,3)],[rule(0,1)]),null);
 assert.deepEqual(layout(h),[[[1,2]],[[2,3]]]);assert.equal(opens(h).length,2);
 assert.match(h.status.textContent,/נפתח חלקית/);
});
test('unconfirmed acknowledgement stops before dispatching any companion or next group',async()=>{
 const h=setup({neverConfirm:true});await h.ctx.openCard(card([book(1,2),book(2,3),book(3,4),book(4,5)],[rule(0,1),rule(2,3)]),null);
 assert.equal(opens(h).length,1);assert.match(h.status.textContent,/לא אישרה/);
 assert.equal(h.ctx.activeCardOpenIds.size,0);
});
test('overlapping groups rejected before changing reader state',async()=>{
 const h=setup();await h.ctx.openCard(card([book(1),book(2),book(3)],[rule(0,1),rule(1,2)]),null);
 assert.equal(opens(h).length,0);assert.match(h.status.textContent,/שתי קבוצות/);
});
test('skip keeps actual current position, move uses fixed location',async()=>{
 const skip=setup({tabs:[[book(1,12)]],active:0});
 await skip.ctx.openCard(card([book(1,30),book(2,40)],[rule(0,1)],{conflictDefault:'skip'}),null);
 assert.deepEqual(layout(skip),[[[1,12],[2,40]]]);
 const move=setup({tabs:[[book(1,12)]],active:0});
 await move.ctx.openCard(card([book(1,30),book(2,40)],[rule(0,1)]),null);
 assert.deepEqual(layout(move),[[[1,30],[2,40]]]);
});
test('another card cannot start while the first holds the reader lock',async()=>{
 const h=setup();const first=h.ctx.openCard(card([book(1,10),book(2,20)],[rule(0,1)]),null);
 await h.ctx.openCard(card([book(3,30)],[],{id:'other'}),null);
 await first;assert.deepEqual(layout(h),[[[1,10],[2,20]]]);
});

test('two parallel identification batches finish out of order without changing card order',async()=>{
  const { ctx }=setup();
  const gates=[];
  ctx.window.Otzaria.call=(method,payload)=>{
    assert.equal(method,'library.resolveBooks');
    return new Promise(resolve=>gates.push(()=>resolve(payload.items.map(item=>book(item.id)))));
  };
  const input=Array.from({length:200},(_,index)=>book(index+1));
  const resolution=ctx.resolveCardBooksCanonical(input,{parallel:true});
  assert.equal(gates.length,2);
  gates[1]();
  await Promise.resolve();
  gates[0]();
  assert.deepEqual(plain(await resolution).map(b=>b.bookUid),input.map(b=>b.bookUid));
});
