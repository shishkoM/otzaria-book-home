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
  const contexts = [];
  async function view(options={}, shared=null) {
    const context = shared || await browser.newContext();
    if (!shared) contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('pageerror', error=>failures.push(error.message));
    await page.exposeFunction('primaryGet', () => primary);
    await page.exposeFunction('primarySet', value => { writes++; primary=value; return true; });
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
                return window.primaryGet();
              }
              if (p.key==='home_page_content_search_settings_v1' && options.regex)
                return {mode:'exact',regexEnabled:true,regexCaseSensitive:true,limit:100,scope:{cardId:'A'}};
              return null;
            case 'storage.set': return p.key===key ? !options.failWrite && window.primarySet(p.value) : true;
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
    console.log('Issue 13: verified read failures, three two-page storage models, edition scans, recycle bin and portable backups');
  } finally { await Promise.all(contexts.splice(0).map(ctx=>ctx.close())); }
};
