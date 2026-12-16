'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'..','script.js'),'utf8');
const manifest = require('../manifest.json');
function fixture(tabs, options={}) {
  const calls=[];
  const ctx=vm.createContext({
    Date, Promise, setTimeout: cb=>queueMicrotask(cb), console:{warn(){}},
    homeFirstOpenPending:true, homeClosePending:false,
    homeSettingsLoad:null, homeSettingsReady:true, homeSettingsSaving:false, supportsNewHome:true,
    homeSettings:{newHome:true,closeHome:true},
    t:x=>x, showPluginSnack:x=>calls.push({method:"snack",payload:x}),
    cardEditor:{open:false}, activeCardsSave:null,pendingCardsSave:null,
    unwrapHostResponse:r=>r?.success===true?r.data:r,
    window:{Otzaria:{async call(method,payload) {
      calls.push({method,payload});
      if(method==='reader.getCurrentState') return {success:true,data:{openTabs:tabs}};
      if(method==='reader.closeTab') return options.closeResult??true;
      if(method==='plugin.openSelf') return options.open?.() ?? true;
      throw new Error(method);
    }}}
  });
  for(const name of ['markHomeInstanceUsed','requestNewHomeTab','handleHomeNewTabRequest','closeHomeAfterNavigation']){
    const match=source.match(new RegExp('^  (?:async )?function '+name+'\\([\\s\\S]*?^  }','m'));
    assert.ok(match,name);vm.runInContext(match[0],ctx);
  }
  return {ctx,calls};
}
test('manifest declares the minimum app version enforced for multiple instances',()=>{
  assert.equal(manifest.version,'0.1.5');
  assert.equal(manifest.minAppVersion,'0.9.99');
  assert.equal(manifest.contributes.toolTab.allowMultipleInstances,true);
});
test('initial plus is already a new home; later requests open a new instance each time',async()=>{
  const {ctx,calls}=fixture([]);
  assert.equal(await ctx.handleHomeNewTabRequest({source:'newTabButton'}),false);
  await Promise.all([ctx.handleHomeNewTabRequest({source:'newTabButton'}),ctx.handleHomeNewTabRequest({source:'newTabButton'})]);
  await ctx.handleHomeNewTabRequest({param:{source:'book-home-new-instance'}});
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>c.method==='plugin.openSelf'&&c.payload.newTab===true));
});
test('a native + that already created its tab never requests a second one, even after resume', async()=>{
  const {ctx,calls}=fixture([]);
  ctx.markHomeInstanceUsed();
  assert.equal(await ctx.handleHomeNewTabRequest({source:'newTabButton',newTabCreated:true}),false);
  assert.deepEqual(calls,[]);
});
test('close only the originating instance, not another home or the new reader',async()=>{
  const {ctx,calls}=fixture([{toolId:'book-home',isSelf:false},{toolId:'book-home',isSelf:true},{bookUid:'book'}]);
  assert.equal(await ctx.closeHomeAfterNavigation(),true);
  assert.equal(calls.at(-1).method,'reader.closeTab');assert.equal(calls.at(-1).payload.index,1);
});
test('never guess the origin or close with an active editor',async()=>{
  for(const tabs of [[],[{toolId:'book-home'}],[{isSelf:true},{isSelf:true}]]){
    const {ctx,calls}=fixture(tabs);
    assert.equal(await ctx.closeHomeAfterNavigation(),false);
    assert.ok(!calls.some(c=>c.method==='reader.closeTab'));
  }
  const {ctx,calls}=fixture([{isSelf:true},{bookUid:'book'}]);
  ctx.cardEditor.open=true;
  assert.equal(await ctx.closeHomeAfterNavigation(),false);
  assert.ok(!calls.some(c=>c.method==='reader.closeTab'));
});
test('plugin opening must be visible in the host before closing home',async()=>{
  const {ctx,calls}=fixture([{isSelf:true}]);
  assert.equal(await ctx.closeHomeAfterNavigation('other-plugin'),false);
  assert.ok(!calls.some(c=>c.method==='reader.closeTab'));
  const other=fixture([{isSelf:true},{toolId:'other-plugin'}]);
  assert.equal(await other.ctx.closeHomeAfterNavigation('other-plugin'),true);
});

test('instance-open events never recursively request another tab',async()=>{
  const {ctx,calls}=fixture([]);
  assert.equal(await ctx.handleHomeNewTabRequest({param:{source:'book-home-new-instance'}}),false);
  assert.equal(calls.length,0);
});

test('a delayed first native event is still the first; rapid consecutive clicks are not discarded',async()=>{
  const {ctx,calls}=fixture([]);
  assert.equal(await ctx.handleHomeNewTabRequest({source:'newTabButton'}),false);
  await Promise.all(Array.from({length:4},()=>ctx.handleHomeNewTabRequest({source:'newTabButton'})));
  assert.equal(calls.filter(c=>c.method==='plugin.openSelf').length,4);
});
test('a suspended first request cannot block delivery of later clicks',async()=>{
  let finish;
  const pending=new Promise(resolve=>{finish=resolve;});
  const {ctx,calls}=fixture([],{open:()=>pending});
  ctx.markHomeInstanceUsed();
  const a=ctx.handleHomeNewTabRequest({source:'newTabButton'});
  const b=ctx.handleHomeNewTabRequest({source:'newTabButton'});
  assert.equal(calls.filter(c=>c.method==='plugin.openSelf').length,2);
  finish(true); assert.deepEqual(await Promise.all([a,b]),[true,true]);
});
test('explicit new-home button opens a fresh instance even on the first document',async()=>{
  const {ctx,calls}=fixture([]);
  assert.equal(await ctx.requestNewHomeTab(),true);
  assert.equal(calls[0].payload.newTab,true);
  assert.equal(await ctx.handleHomeNewTabRequest({param:{source:'book-home-new-instance'}}),false);
  assert.equal(calls.length,1);
});
test('a rejected host request is visible and is not retried blindly',async()=>{
  const {ctx,calls}=fixture([],{open:()=>false});
  assert.equal(await ctx.requestNewHomeTab(),false);
  assert.deepEqual(calls.map(c=>c.method),['plugin.openSelf','snack']);
});

test('turning off each tab preference prevents its corresponding SDK operation', async()=>{
  const {ctx,calls}=fixture([{isSelf:true}]);
  ctx.homeSettings.newHome=false;
  ctx.homeSettings.closeHome=false;
  ctx.markHomeInstanceUsed();
  assert.equal(await ctx.handleHomeNewTabRequest({source:'newTabButton'}),false);
  assert.equal(await ctx.requestNewHomeTab(),false);
  assert.equal(await ctx.closeHomeAfterNavigation(),false);
  assert.equal(calls.length,0);
  ctx.homeSettings.newHome=true;
  ctx.supportsNewHome=false;
  assert.equal(await ctx.requestNewHomeTab(),false);
  assert.equal(calls.length,0);
});
