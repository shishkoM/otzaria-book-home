'use strict';
// Runs in the same fresh extraction as the other Chromium acceptance tests.
// Primary storage lives in the harness, independently of each WebView's origin.
const assert = require('node:assert/strict');
const key = 'home_page_cards_v1';
const stamp = '2026-12-01T10:00:00Z';
const book = id => ({ id, title:'Same title', bookId:'edition-'+id, bookUid:'uid-'+id, type:'text',
  source:'library', index:0, positions:[{index:0}], positionMode:'fixed' });
const card = (id, books=[book(1)]) => ({ id, name:id, books, createdAt:stamp, updatedAt:stamp,
  layoutRules:[], conflictDefault:'ask', hiddenFromHome:false });
const base = () => ({schemaVersion:2, cards:[card('A')], updatedAt:stamp});
module.exports = async function verifyCards(browser, address) {
  let primary, writes, file, failures = [];
  const contexts = [], claims=new Set();
  let race=null;
  async function view(options={}, shared=null) {
    const context = shared || await browser.newContext();
    if (!shared) contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('pageerror', error=>failures.push(error.message));
    await page.exposeFunction('primaryGet', () => {
      if (!race || race.released) return primary;
      const snapshot=structuredClone(primary);
      return new Promise(resolve=>{
        race.readers.push(()=>resolve(snapshot));
        if (race.readers.length===2) {
          race.released=true;
          race.readers.forEach(release=>release());
        }
      });
    });
    await page.exposeFunction('claimWrite', async name=>{
      if (race && options.writer !== race.first && !race.firstEntered) {
        await new Promise(resolve=>race.allowOther=resolve);
      }
      claims.add(name);
      return true;
    });
    await page.exposeFunction('listWrites', ()=>{
      if (race && claims.size>1) {
        race.contended=true;
        race.finishFirst?.();
      }
      return [...claims];
    });
    await page.exposeFunction('releaseWrite', name=>claims.delete(name));
    await page.exposeFunction('primarySet', async value => {
      if (race && !race.firstEntered) {
        race.firstEntered=true;
        race.allowOther?.();
        await new Promise(resolve=>race.finishFirst=resolve);
      }
      writes++;
      primary=value;
      return true;
    });
    await page.exposeFunction('readBackup', () => file);
    await page.route('http://127.0.0.1:39435/upload', route=>{
      if (route.request().method()==='PUT') file=route.request().postData();
      return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*',
        'Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'PUT, OPTIONS'},body:''});
    });
    await page.addInitScript(({key,options})=>{
      const permissions=['library.books.read','library.content.read','reader.open','search.fulltext.read','fs.user_files.read','fs.user_files.write'];
      window.options=options;
      window.events={};
      window.booksRead=[];
      const get=Storage.prototype.getItem, set=Storage.prototype.setItem;
      if (options.local && !sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, JSON.stringify(options.local));
        sessionStorage.setItem('seeded','1');
      }
      Storage.prototype.getItem=function(k){
        if (k===key && options.failLocalRead) throw Error('Temporary local failure');
        return get.call(this,k);
      };
      Storage.prototype.setItem=function(k,v){
        if (k===key && options.failLocalWrite) throw Error('Quota');
        return set.call(this,k,v);
      };
      window.Otzaria={
        on(name,callback){window.events[name]=callback;},
        async call(method,p={}){
          switch(method) {
            case 'storage.get':
              if (p.key===key) {
                if (options.failRead) throw Error('Temporary read failure');
                if (options.staleOnce) {
                  const value=options.staleOnce;
                  options.staleOnce=null;
                  return value;
                }
                const value=await window.primaryGet();
                return !options.reorder ? value : JSON.parse(JSON.stringify(value),(_,item)=>
                  !item || typeof item!=='object' || Array.isArray(item) ? item :
                    Object.fromEntries(Object.entries(item).reverse()));
              }
              if (p.key==='home_page_content_search_settings_v1' && options.regex)
                return {mode:'exact',regexEnabled:true,regexCaseSensitive:true,limit:100,scope:{cardId:'A'}};
              return null;
            case 'storage.set':
              if (p.key.startsWith(key+':writer:')) return window.claimWrite(p.key);
              if (p.key===key && options.droppedWrite) return true;
              return p.key===key ? !options.failWrite && window.primarySet(p.value) : true;
            case 'storage.list': return options.incompleteList ? [] : window.listWrites();
            case 'storage.remove': return window.releaseWrite(p.key);
            case 'plugin.setNewTabPage': return true;
            case 'app.getGrantedPermissions': return permissions;
            case 'reader.getCurrentState': return {openTabs:[]};
            case 'library.resolveBooks': return p.items.map(({id})=>({id,bookUid:'uid-'+id,bookId:'edition-'+id,
              title:'Same title',source:'library',type:'text'}));
            case 'library.getBookContent':
              window.booksRead.push(p.bookUid);
              return ['uid-8','uid-9'].includes(p.bookUid)?'needle':'none';
            case 'search.getOptions': return {};
            case 'fs.beginBinaryWrite': return {uploadUrl:'http://127.0.0.1:39435/upload',writeToken:'test'};
            case 'fs.commitUserFileWrite': return {cancelled:false};
            case 'fs.pickUserFile': return {cancelled:false,token:'test'};
            case 'fs.readTextFile': return window.readBackup();
            default: return [];
          }
        }
      };
      window.addEventListener('DOMContentLoaded',()=>window.events['plugin.boot']({
        app:{version:'0.9.98.1',language:options.en?'en':'he',textDirection:options.en?'ltr':'rtl'},
        permissions,connectivity:{isOfflineMode:true,isOnline:false}
      }));
    },{key,options});
    await page.goto(address);
    await page.waitForFunction(()=>document.querySelector('.card-shortcut') ||
      !document.querySelector('#card-read-warning').classList.contains('hidden') || document.querySelector('#cards-status').textContent);
    return page;
  }
  async function add(page,name) {
    await page.evaluate(()=>window.events['reader.toolbar_item_clicked']({
      itemId:'book-home-create-card-from-book',currentBook:'Source',currentType:'text',currentId:9,currentIndex:2
    }));
    await page.fill('#groupName',name);
    await page.click('#saveGroupButton');
    await page.waitForSelector('#groupDialog',{state:'hidden'});
  }
  const names=p=>p.locator('.card-shortcut-name').allTextContents();
  async function finish() {
    await Promise.all(contexts.splice(0).map(ctx=>ctx.close()));
    assert.deepEqual(failures,[]);
    assert.equal(claims.size,0);
    writes=0;
  }
  const menu=async(p,action)=>{
    await p.click('#add-card');
    await p.click('[data-card-action="'+action+'"]');
  };
  const remove=async p=>{
    await p.locator('.card-shortcut').first().dblclick();
    await p.click('#deleteGroupButton');
    await p.click('#deleteCardConfirmAccept');
  };
  try {
    {
      primary=base(); writes=0;
      const p=await view();
      for (const id of [5,6,7]) {
        await p.evaluate(id=>window.events['reader.toolbar_item_clicked']({
          itemId:'book-home-create-card-from-book',currentBook:'Book '+id,currentType:'text',currentId:id,currentIndex:id
        }),id);
        await p.fill('#groupName','Draft '+id);
      }
      for (const id of [7,6,5]) {
        await p.waitForFunction(id=>document.querySelector('#groupName').value==='Draft '+id,id);
        await p.click('#saveGroupButton');
      }
      await p.waitForSelector('#groupDialog',{state:'hidden'});
      assert.deepEqual(primary.cards.slice(1).map(c=>c.name),['Draft 7','Draft 6','Draft 5']);
      assert.deepEqual(primary.cards.slice(1).map(c=>c.books[0].index),[7,6,5]);
      await finish();
    }
    for (const [failRead,failLocalRead] of [[false,false],[true,false],[false,true],[true,true]]) {
      primary={...base(),cards:[card('A'),card('B')],updatedAt:'2026-12-01T11:00:00Z'};
      writes=0;
      const p=await view({local:base(),failRead,failLocalRead});
      if (failRead||failLocalRead) {
        assert.equal(await p.isVisible('#retry-cards'),true);
        assert.deepEqual(await names(p),failRead?(failLocalRead?[]:['A']):['A','B']);
        await p.evaluate(()=>Object.assign(window.options,{failRead:false,failLocalRead:false}));
        await p.click('#retry-cards');
        await p.waitForSelector('#card-read-warning',{state:'hidden'});
      }
      assert.deepEqual(await names(p),['A','B']);
      assert.equal(writes,0);
      assert.deepEqual(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),base());
      await finish();
    }
    for (const kind of ['shared','isolated','quota']) {
      primary=base();
      const first=await view({local:base(),failLocalWrite:kind==='quota'});
      const other=await view({local:base()},kind==='shared'?first.context():null);
      await add(first,'B');
      await add(other,'C');
      assert.deepEqual(primary.cards.map(c=>c.name),['A','B','C'],kind);
      assert.equal(writes,2);
      await finish();
    }
    primary=base();
    const keys=await view();
    await keys.evaluate(()=>{
      window.activation=[];
      window.identifications=0;
      const call=window.Otzaria.call;
      window.Otzaria.call=(method,payload)=>{
        if (method==='library.resolveBooks') {
          window.identifications++;
          // Hold the acknowledgement until after the current DOM event.
          // A synchronous double can finish during the microtask checkpoint
          // before the same click bubbles to the document.
          return new Promise(resolve=>setTimeout(()=>resolve(call(method,payload)),0));
        }
        if (method==='reader.openBook') return Promise.resolve(false);
        return call(method,payload);
      };
      // At event bubbling time an immediate open has already marked the button busy.
      document.addEventListener('click',e=>{
        const b=e.target.closest('.card-shortcut');
        if (b) window.activation.push([e.detail,b.disabled,window.identifications]);
      });
    });
    for (const key of ['Enter','Space']) {
      await keys.press('.card-shortcut',key);
      await keys.waitForSelector('.card-shortcut:enabled');
    }
    assert.deepEqual(await keys.evaluate(()=>window.activation),[[0,true,1],[0,true,2]]);
    await keys.dblclick('.card-shortcut');
    await keys.waitForSelector('#groupDialog[open]');
    await keys.waitForTimeout(260);
    assert.equal(await keys.evaluate(()=>window.identifications),2);
    await finish();

    // Conflicting edits must remain visible until the user chooses a copy.
    primary=base();
    const left=await view(), right=await view();
    for (const [page,name] of [[left,'First'],[right,'Second']]) {
      await page.locator('.card-shortcut').dblclick();
      await page.fill('#groupName',name);
    }
    await left.click('#saveGroupButton');
    await left.waitForSelector('#groupDialog',{state:'hidden'});
    await right.click('#saveGroupButton');
    await right.waitForSelector('#card-copy-draft');
    assert.equal(await right.inputValue('#groupName'),'Second');
    assert.equal(primary.cards[0].name,'First');
    await right.click('#card-copy-draft');
    await right.waitForSelector('#card-conflict',{state:'hidden'});
    await right.click('#saveGroupButton');
    await right.waitForSelector('#groupDialog',{state:'hidden'});
    assert.equal(primary.cards.length,2);
    assert.notEqual(primary.cards[0].id,primary.cards[1].id);
    assert.equal(primary.cards[0].name,'First');
    assert.match(primary.cards[1].name,/Second/);
    await finish();

    primary=base();
    const corrupt=await view({local:{...base(),cards:[{id:'bad',books:[null]}]}});
    await corrupt.waitForSelector('#retry-cards');
    assert.deepEqual(await names(corrupt),['A']);
    assert.match(await corrupt.textContent('#card-read-warning'),/פגום/);
    assert.equal(writes,0);
    await finish();

    for (const kind of ['eight','repeat','nine']) {
      const books=Array.from({length:kind==='nine'?9:8},(_,i)=>book(i+1));
      if (kind==='repeat') books.splice(1,0,{...book(1),positionMode:'last'});
      primary={...base(),cards:[card('A',books)]};
      const p=await view({regex:true});
      await p.fill('#content-search','needle');
      await p.press('#content-search','Enter');
      await p.waitForSelector('.content-result');
      await p.waitForFunction(()=>document.querySelector('#content-search-results').getAttribute('aria-busy')==='false');
      assert.deepEqual(await p.evaluate(()=>window.booksRead),Array.from({length:8},(_,i)=>'uid-'+(i+1)));
      assert.equal(await p.isVisible('#content-scan-more'),kind==='nine');
      if (kind==='nine') {
        assert.match(await p.textContent('#content-search-status'),/8\/9/);
        await p.click('#content-scan-more');
        await p.waitForFunction(()=>document.querySelectorAll('.content-result').length===2);
        assert.deepEqual((await p.evaluate(()=>window.booksRead)).slice(8),['uid-9']);
        await p.waitForSelector('#content-scan-more',{state:'hidden'});
      }
      assert.equal(writes,0);
      await finish();
    }
    primary={...base(),cards:[{...card('A',[book(1),{...book(2),positionMode:'last'}]),
      layoutRules:[{mode:'side',bookIndexes:[0,1]}]}, {...card('B'),hiddenFromHome:true}]};
    const p=await view({en:true,failWrite:true});
    assert.equal(await p.isVisible('#restore-card'),false);
    await remove(p);
    await p.waitForSelector('#card-draft-status.error');
    assert.deepEqual(await names(p),['A']);
    assert.equal(writes,0);
    await p.evaluate(()=>window.options.failWrite=false);
    await p.click('#deleteGroupButton');
    await p.click('#deleteCardConfirmAccept');
    await p.waitForSelector('#undo-card-delete');
    assert.equal(primary.trash.length,1);
    const original=primary.trash[0].card;
    assert.equal(primary.cards[0].hiddenFromHome,true);
    await p.reload();
    await p.waitForSelector('#restore-card:not([disabled])',{state:'attached'});
    await p.press('#add-card','Enter');
    await p.waitForSelector('#restore-card');
    assert.match(await p.textContent('#restore-card'),/Restore/i);
    await p.press('#restore-card','Enter');
    await p.click('#card-manager-extra');
    await p.click('#card-manager-cancel');
    assert.equal(writes,1);
    await p.evaluate(()=>window.options.failWrite=false);
    await p.press('#card-manager-accept','Enter');
    await p.waitForSelector('#card-manager',{state:'hidden'});
    assert.equal(await p.evaluate(()=>document.activeElement.id),'add-card');
    assert.deepEqual(primary.cards[0],original);
    assert.equal(primary.trash.length,0);
    await menu(p,'backup');
    await p.click('#card-manager-accept');
    await p.waitForSelector('#card-manager',{state:'hidden'});
    const archive=file;
    assert.deepEqual(JSON.parse(file).cards,primary.cards);
    // A second view restores a selection while the first is confirming
    // permanent deletion. The first must refresh, never erase that change.
    await p.evaluate(()=>window.options.failWrite=false);
    await remove(p);
    await p.waitForSelector('#undo-card-delete');
    const second=await view();
    await menu(p,'trash');
    await p.click('#card-manager-extra');
    await menu(second,'trash');
    await second.click('#card-manager-accept');
    await second.waitForSelector('#card-manager',{state:'hidden'});
    const restored=structuredClone(primary);
    await p.click('#card-manager-accept');
    await p.waitForSelector('#card-manager',{state:'hidden'});
    assert.deepEqual(primary,restored);
    assert.equal(primary.trash.length,0);
    assert.deepEqual(await names(p),['A']);
    await remove(p);
    await p.waitForSelector('#undo-card-delete');
    await p.click('#undo-card-delete');
    await p.waitForSelector('.card-shortcut');
    assert.deepEqual(primary.cards[0],original);
    await remove(p);
    await p.waitForSelector('#undo-card-delete');
    await menu(p,'trash');
    await p.click('#card-manager-extra');
    await p.click('#card-manager-accept');
    await p.waitForSelector('#card-manager',{state:'hidden'});
    assert.equal(primary.trash.length,0);
    assert.equal(primary.cards.length,1);
    assert.equal(primary.cards[0].hiddenFromHome,true);
    assert.equal(await p.locator('#restore-card').isDisabled(),true);
    await finish();
    primary=null;
    const target=await view();
    file='{broken';
    await menu(target,'backup');
    await target.click('#card-manager-extra');
    await target.waitForSelector('#card-manager-message');
    assert.equal(writes,0);
    await target.click('#card-manager-cancel');
    file=archive;
    await menu(target,'backup');
    await target.click('#card-manager-extra');
    await target.waitForSelector('#card-manager-list p');
    await target.click('#card-manager-cancel');
    assert.equal(writes,0);
    await menu(target,'backup');
    await target.click('#card-manager-extra');
    await target.waitForSelector('#card-manager-list p');
    await target.click('#card-manager-accept');
    await target.waitForSelector('.card-shortcut');
    assert.deepEqual(primary.cards,JSON.parse(archive).cards);
    await finish();
    // Release two isolated pre-write reads from exactly the same snapshot.
    // Hold the preferred writer's acknowledgement until the other has entered
    // contention, forcing overlap in both possible write orders.
    for (const first of ['B','C']) {
      primary=base();
      const left=await view({writer:'B'}), right=await view({writer:'C'});
      race={first, readers:[], released:false, contended:false};
      await Promise.all([add(left,'B'),add(right,'C')]);
      assert.equal(race.released,true);
      assert.equal(race.contended,true);
      assert.deepEqual(primary.cards.map(c=>c.name),['A',first,first==='B'?'C':'B']);
      assert.equal(writes,2);
      race=null;
      await finish();
    }
    // A misleading success reply or an incomplete list of claims must not
    // close the editor, report success or update the local mirror.
    for (const flag of ['droppedWrite','incompleteList']) {
      primary=base();
      const draft=await view({[flag]:true});
      await draft.locator('.card-shortcut').dblclick();
      await draft.fill('#groupName','Unsaved');
      await draft.click('#saveGroupButton');
      await draft.waitForSelector('#card-copy-draft');
      assert.equal(await draft.inputValue('#groupName'),'Unsaved');
      assert.equal(primary.cards[0].name,'A');
      assert.equal(await draft.evaluate(k=>localStorage.getItem(k),key),null);
      await finish();
    }

    // An edit cannot overwrite another view's deletion, even if the card
    // existed in the original revision of both editors.
    primary=base();
    const editor=await view(), deleting=await view();
    await editor.locator('.card-shortcut').dblclick();
    await editor.fill('#groupName','Uncommitted');
    await remove(deleting);
    await deleting.waitForSelector('#undo-card-delete');
    await editor.click('#saveGroupButton');
    await editor.waitForSelector('#card-copy-draft');
    assert.equal(await editor.inputValue('#groupName'),'Uncommitted');
    assert.deepEqual(primary.cards,[]);
    assert.equal(primary.trash[0].card.name,'A');
    assert.equal(writes,1);
    await finish();

    // A build-42 snapshot can be exported before any schema-3 write.
    primary={...base(),cards:[{...card('A',[book(1),{...book(2),positionMode:'last'}]),
      layoutRules:[{mode:'side',bookIndexes:[0,1]}]}, {...card('H'),hiddenFromHome:true}]};
    const exporter=await view({local:primary}), writer=await view();
    const backup=async p=>{
      await p.click('#card-manager-accept');
      await p.waitForSelector('#card-manager',{state:'hidden'});
      return JSON.parse(file);
    };
    await menu(exporter,'backup');
    const migrated=await backup(exporter);
    assert.equal(migrated.cards.length,2);
    assert.equal(migrated.cards[1].hiddenFromHome,true);
    assert.equal(migrated.cards[0].books[1].positionMode,'last');
    assert.deepEqual(migrated.cards[0].layoutRules[0].bookIndexes,[0,1]);
    assert.equal(writes,0);
    await menu(exporter,'backup');
    await add(writer,'B');
    const added=await backup(exporter);
    assert.deepEqual(added.cards,primary.cards);
    assert.deepEqual(added.cards.map(c=>c.name),['A','H','B']);
    await menu(exporter,'backup');
    await remove(writer);
    await writer.waitForSelector('#undo-card-delete');
    const removed=await backup(exporter);
    assert.deepEqual(removed.trash,primary.trash);
    assert.deepEqual(removed.cards,primary.cards);
    assert.equal(removed.trash.length,1);
    await menu(exporter,'backup');
    await menu(writer,'trash');
    await writer.click('#card-manager-extra');
    assert.match(await writer.textContent('#card-manager-message'),/1/);
    await writer.click('#card-manager-accept');
    await writer.waitForSelector('#card-manager',{state:'hidden'});
    assert.deepEqual((await backup(exporter)).trash,[]);
    await menu(exporter,'backup');
    file=null;
    await exporter.evaluate(()=>window.options.failRead=true);
    await exporter.click('#card-manager-accept');
    await exporter.waitForFunction(()=>document.querySelector('#card-manager-message').textContent.includes('לא נוצר גיבוי'));
    assert.equal(file,null);
    await exporter.evaluate(({key,value})=>{
      window.options.failRead=false;
      localStorage.setItem(key,JSON.stringify(value));
    },{key,value:{...primary,cards:[]}});
    await exporter.click('#card-manager-accept');
    await exporter.waitForSelector('#card-manager:not([aria-busy])');
    assert.equal(file,null);
    await finish();

    primary=null;
    file=JSON.stringify(removed);
    const imported=await view();
    await menu(imported,'backup');
    await imported.click('#card-manager-extra');
    await imported.waitForSelector('#card-manager-list p');
    await imported.click('#card-manager-accept');
    await imported.waitForSelector('#card-manager',{state:'hidden'});
    assert.deepEqual(primary.cards,removed.cards);
    assert.deepEqual(primary.trash,removed.trash);
    await finish();

    for (const shared of [false,true]) {
      primary=base();
      const owner=await view(), observer=await view({},shared?owner.context():null);
      await remove(owner);
      await owner.waitForSelector('#undo-card-delete');
      await observer.press('#add-card','Enter');
      await observer.waitForSelector('#restore-card');
      assert.equal(await observer.evaluate(()=>document.activeElement.dataset.cardAction),'empty');
      await observer.focus('#restore-card');
      await owner.click('#undo-card-delete');
      await owner.waitForSelector('.card-shortcut');
      await observer.waitForSelector('#restore-card',{state:'hidden'});
      assert.equal(await observer.locator('#restore-card').isDisabled(),true);
      assert.equal(await observer.evaluate(()=>document.activeElement.dataset.cardAction),'empty');
      await remove(owner);
      await owner.waitForSelector('#undo-card-delete');
      await observer.waitForSelector('#restore-card');
      await menu(owner,'trash');
      await owner.click('#card-manager-extra');
      await owner.click('#card-manager-accept');
      await owner.waitForSelector('#card-manager',{state:'hidden'});
      await observer.waitForSelector('#restore-card',{state:'hidden'});
      await observer.keyboard.press('End');
      assert.equal(await observer.evaluate(()=>document.activeElement.dataset.cardAction),'backup');
      await finish();
    }
    // Simulate a host that changes JSON field order even on read-back.
    // A legacy mirror with newer audit times must not lock matching cards.
    const later='2026-12-02T12:00:00Z';
    primary={...base(),schemaVersion:3,trash:[]};
    const reordered=await view({local:{...base(),updatedAt:later,
      cards:[{...card('A'),updatedAt:later}]},reorder:true});
    assert.equal(await reordered.isVisible('#card-read-warning'),false);
    assert.equal(writes,0);
    await add(reordered,'B');
    assert.equal(writes,1);
    assert.deepEqual(primary.cards.map(c=>c.name),['A','B']);
    await reordered.reload();
    await reordered.waitForSelector('.card-shortcut');
    await menu(reordered,'backup');
    assert.deepEqual((await backup(reordered)).cards,primary.cards);
    await finish();

    // A concurrent publication between the SDK and local reads self-heals.
    primary={...base(),cards:[card('A'),card('B')],updatedAt:later};
    const raceRead=await view({local:primary,staleOnce:base()});
    await raceRead.waitForSelector('.card-shortcut');
    assert.equal(await raceRead.isVisible('#card-read-warning'),false);
    assert.deepEqual(await names(raceRead),['A','B']);
    assert.equal(writes,0);
    await finish();

    // Real differences in position, hidden cards and trash survive recovery.
    const bin=(id,name)=>({id,deletedAt:stamp,index:0,card:card(name)});
    const local={...base(),schemaVersion:3,trash:[bin('del','L')],
      cards:[card('A',[{...book(1),positions:[{index:24,ref:'local'}]}]),card('B'),
        {...card('Hidden'),hiddenFromHome:true}]};
    primary={...base(),schemaVersion:3,trash:[bin('del','S')],cards:[card('A'),card('B')]};
    const conflict=await view({local});
    await conflict.click('#review-card-copies');
    assert.match(await conflict.textContent('#card-manager-list'),/Hidden/);
    await conflict.click('#card-manager-cancel');
    assert.equal(writes,0);
    assert.deepEqual(await conflict.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),local);
    await conflict.click('#review-card-copies');
    // Intervening write at the very same timestamp invalidates the preview.
    primary.cards.push(card('C'));
    await conflict.click('#card-manager-accept');
    await conflict.waitForSelector('#card-manager',{state:'hidden'});
    assert.equal(writes,0);
    await conflict.click('#review-card-copies');
    await conflict.click('#card-manager-accept');
    await conflict.waitForSelector('#card-manager',{state:'hidden'});
    assert.equal(writes,1);
    assert.equal(await conflict.isVisible('#card-read-warning'),false);
    assert.equal(primary.cards.length,5);
    assert.deepEqual(primary.cards.slice(0,3).map(c=>c.id),['A','B','C']);
    assert.equal(primary.cards[0].books[0].positions[0].index,0);
    assert.notEqual(primary.cards[3].id,'A');
    assert.deepEqual(primary.cards[3].books[0].positions,[{index:24,ref:'local'}]);
    assert.equal(primary.cards[4].hiddenFromHome,true);
    assert.deepEqual(primary.trash.map(t=>t.card.name),['S','L']);
    assert.notEqual(primary.trash[0].id,primary.trash[1].id);
    assert.deepEqual(await conflict.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),primary);
    await conflict.reload();
    await conflict.waitForSelector('.card-shortcut');
    await menu(conflict,'backup');
    const recovered=await backup(conflict);
    assert.deepEqual(recovered.cards,primary.cards);
    assert.deepEqual(recovered.trash,primary.trash);
    await finish();
    console.log('Card copies: reordered bridge, clock skew, torn read, cancel, intervening edit, recovery, reload and export passed.');
    console.log('Issue 14: isolated writers, draft conflict, live bin, build 42, fresh backup and clean import passed.');
    console.log('Issue 13: verified read failures, three two-page storage models, edition scans, recycle bin and portable backups');
  } finally { await Promise.all(contexts.splice(0).map(ctx=>ctx.close())); }
};
