'use strict';
// Actual packaged-page integration with a deterministic SDK fixture. Real
// Chromium executes rendering, input events and the local Regex Worker.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const root = process.env.TEST_SITE_ROOT || path.join(__dirname,'..');
const artifacts = process.env.TEST_ARTIFACT_DIR || path.join(__dirname,'..','artifacts');
fs.mkdirSync(artifacts,{recursive:true});
const server = http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(path.resolve(root)+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 const ext=path.extname(file);
 res.setHeader('Content-Type',ext==='.js'?'text/javascript':ext==='.css'?'text/css':ext==='.svg'?'image/svg+xml':'text/html; charset=utf-8');
 res.end(fs.readFileSync(file));
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH||undefined,headless:true});
 const errors=[];
 try {
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.__calls=[];window.__events={};window.__returned=0;window.__bookText='x'.repeat(4998)+'אב\nגד\nסוף';
   window.__heartbeat=0;setInterval(()=>window.__heartbeat++,10);
   const result=index=>({id:1,bookId:'book',book:'ספר לבדיקה',type:'text',source:'library',index,reference:`שורה ${index+1}`,text:`קטע לבדיקה מספר ${index}`});
   window.Otzaria={
    on(name,handler){window.__events[name]=handler;},
    call(method,payload={}){
     window.__calls.push({method,payload});
     if(method==='search.query') {
      let index=payload.offset,stopped=false,pending=null;
      const hanging=payload.query==='pending';
      return {[Symbol.asyncIterator](){return {
       async next(){
        if(stopped)return{done:true};
        if(hanging) return new Promise(resolve=>pending=resolve);
        if(index>=payload.offset+payload.limit)return{done:true};
        const count=Math.min(10,payload.offset+payload.limit-index),start=index;index+=count;
        return{done:false,value:{results:Array.from({length:count},(_,i)=>result(start+i)),total:10000,offset:payload.offset,limit:payload.limit}};
       },
       return(){stopped=true;window.__returned++;pending?.({done:true});return Promise.resolve({done:true});}
      };}};
     }
     if(method==='storage.get') {
      if(payload.key==='home_page_content_search_settings_v1'&&location.search.includes('regex'))return Promise.resolve({
       mode:'exact',regexEnabled:true,regexCaseSensitive:true,limit:100,scope:{books:[{id:1,...(location.search.includes('multi')?{bookUid:'verified-book'}:{}),bookId:'book',title:'ספר לבדיקה',type:'text',source:'library'}]}
      });
      return Promise.resolve(null);
     }
     if(method==='search.getOptions')return Promise.resolve({});
     if(method==='library.getBookContent')return Promise.resolve(window.__bookText.slice(payload.offset,payload.offset+payload.limit));
     if(method==='reader.openBook'||method==='reader.openSearchTab')return Promise.resolve(true);
     if(method==='reader.getCurrentState')return Promise.resolve({tabs:[]});
     if(method==='app.getGrantedPermissions')return Promise.resolve(['library.books.read','library.content.read','reader.open','history.read','search.fulltext.read']);
     if(method==='plugin.setNewTabPage')return Promise.resolve(true);
     if(method==='app.getLocale')return Promise.resolve({language:'he',textDirection:'rtl'});
     return Promise.resolve([]);
    }
   };
   window.addEventListener('DOMContentLoaded',()=>window.__events['plugin.boot']?.({app:{version:'0.9.98.1',language:'he',textDirection:'rtl'},permissions:['library.books.read','library.content.read','reader.open','history.read','search.fulltext.read']}));
  });
  const address=`http://127.0.0.1:${server.address().port}/index.html`;
  await require("./issue13.cjs")(browser,address);
  await page.goto(address);
  await page.evaluate(()=>window.HomeDiagnostics.enable());
  await page.fill('#content-search','בדיקה');await page.locator('#content-search').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#content-search-results').getAttribute('aria-busy')==='false'&&document.querySelectorAll('.content-result').length===100);
  assert.equal(await page.evaluate(()=>window.__calls.filter(c=>c.method==='search.query').length),1);
  await page.locator('#content-search').focus();await page.keyboard.press('ArrowDown');
  const firstActive=await page.locator('#content-search').getAttribute('aria-activedescendant');assert.ok(firstActive);
  await page.keyboard.press('ArrowDown');assert.notEqual(await page.locator('#content-search').getAttribute('aria-activedescendant'),firstActive);
  for(let number=2;number<=5;number++) {
   await page.click('#content-search-load-more');
   await page.waitForFunction(number=>document.querySelector('#content-search-page-status').textContent.includes(`עמוד ${number}`)&&document.querySelector('#content-search-results').getAttribute('aria-busy')==='false',number);
   assert.equal(await page.locator('.content-result').count(),100);
  }
  for(let number=4;number>=1;number--) {
   await page.click('#content-search-previous');
   await page.waitForFunction(number=>document.querySelector('#content-search-page-status').textContent.includes(`עמוד ${number}`)&&document.querySelector('#content-search-results').getAttribute('aria-busy')==='false',number);
  }
  const offsets=await page.evaluate(()=>window.__calls.filter(c=>c.method==='search.query').map(c=>c.payload.offset));
  assert.ok(offsets.filter(offset=>offset===0).length===2,'evicted first page fetched again');
  await page.locator('.content-result').first().click();
  assert.equal(await page.evaluate(()=>window.__calls.filter(c=>c.method==='reader.openBook').at(-1).payload.index),0);
  await page.evaluate(()=>window.__events['plugin.suspended']());
  await page.evaluate(()=>window.__events['plugin.resumed']());
  await page.waitForFunction(()=>document.querySelectorAll('.content-result').length===100);
  assert.equal(await page.evaluate(()=>window.__calls.filter(c=>c.method==='search.query').length),offsets.length);
  await page.click('#content-search-native-button');
  await page.waitForFunction(()=>window.__calls.some(c=>c.method==='reader.openSearchTab'));
  const native=await page.evaluate(()=>window.__calls.find(c=>c.method==='reader.openSearchTab').payload);
  assert.equal(native.autoSearch,true);assert.ok(!('order'in native.settings)&&!('limit'in native.settings));
  await page.fill('#content-search','pending');await page.locator('#content-search').press('Enter');
  await page.waitForFunction(()=>window.__calls.some(c=>c.method==='search.query'&&c.payload.query==='pending'));
  await page.fill('#content-search','changed');
  await page.waitForFunction(()=>window.__returned>0);
  assert.equal(await page.locator('.content-result').count(),0);
  const diagnostics=await page.evaluate(()=>window.HomeDiagnostics.snapshot());

  await page.goto(`${address}?regex=1`);
  await page.fill('#content-search','אב\\nגד');await page.locator('#content-search').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#content-search-results').getAttribute('aria-busy')==='false'&&document.querySelectorAll('.content-result').length===1);
  assert.match(await page.locator('.content-result-ref').textContent(),/שורה 1/);
  assert.match(await page.locator('.content-result-snippet').first().textContent(),/אב\nגד$/);
  await page.locator('.content-result').click();
  const opening=await page.evaluate(()=>window.__calls.filter(c=>c.method==='reader.openBook').at(-1).payload);
  assert.equal(opening.id,1);assert.equal(opening.index,0);assert.equal(opening.searchQuery,'אב\nגד');
  await page.click('#content-search-native-button');
  const regexNative=await page.evaluate(()=>window.__calls.filter(c=>c.method==='reader.openSearchTab').at(-1).payload);
  assert.equal(regexNative.query,'/אב\\nגד/');assert.equal(regexNative.autoSearch,false);
  await page.evaluate(()=>{window.__bookText='a'.repeat(25000)+'!';window.__heartbeat=0;});
  await page.fill('#content-search','(a+)+$');await page.locator('#content-search').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#content-search-status').textContent.includes('מגבלת זמן החישוב'),null,{timeout:10000});
  assert.ok(await page.evaluate(()=>window.__heartbeat)>10,'main-thread input/timers remain responsive while Regex Worker is stuck');
  await page.goto(address+'?regex=1&multi');
  await page.evaluate(()=>{
   window.__bookText='before\nalpha\nbeta\nafter\nnext';
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text;}}});
   const call=window.Otzaria.call;
   window.Otzaria.call=(method,p={})=>{
    if(method!=='reader.getSectionTextMap')return call(method,p);
    const {bookUid,bookId,sectionIndex}=p;
    return Promise.resolve({bookUid,bookId,sectionIndex,renderedText:window.__bookText.split('\n')[sectionIndex]});
   };
  });
  await page.fill('#content-search','alpha\\nbeta');
  await page.press('#content-search','Enter');
  await page.click('.search-preview-trigger');
  await page.click('#content-preview-context');
  await page.waitForSelector('#content-context-after:not(:empty)');
  assert.equal(await page.textContent('#content-context-before'),'before');
  assert.equal(await page.textContent('#content-context-after'),'after');
  await page.click('#content-after-more');
  assert.equal(await page.textContent('#content-context-after'),'after\nnext');
  await page.click('#content-copy-context');
  assert.match(await page.evaluate(()=>window.copied),/ספר לבדיקה[^\n]*\nbefore\nalpha\nbeta\nafter\nnext$/);
  await page.click('#content-preview-copy');
  assert.match(await page.evaluate(()=>window.copied),/ספר לבדיקה[^\n]*\nalpha\nbeta$/);
  console.log('Issue 14: verified multiline match, next line, expansion and both clipboard formats.');
  // Reproduce the actual Windows host's opaque file:// origin without
  // relaxing Chromium's file-access security. The blob worker must work here.
  await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?regex=1');
  assert.equal(await page.evaluate(()=>location.protocol),'file:');
  await page.fill('#content-search','אב\\nגד');await page.locator('#content-search').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#content-search-results').getAttribute('aria-busy')==='false'&&document.querySelectorAll('.content-result').length===1);
  assert.match(await page.locator('.content-result-ref').textContent(),/שורה 1/);
  // Search preferences belong in the original settings panel; no extra row.
  assert.equal(await page.locator('#content-search-quick-regex, #content-search-quick-summary, #content-search-quick-reset').count(),0);
  await page.click('#content-search-settings-button');
  await page.click('#content-reset-settings');
  assert.equal(await page.locator('#content-regex-enabled').isChecked(),false);
  await page.click('#content-search-settings-button');
  await page.locator('#content-search').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#content-search-results').getAttribute('aria-busy')==='false'&&document.querySelectorAll('.content-result').length===100);
  // A hidden invalid number used to block requestSubmit via native form
  // validation. The actual Enter event must submit sanitized settings.
  await page.evaluate(()=>{document.querySelector('#content-limit').value='999.5';});
  await page.fill('#content-search','שלום');await page.locator('#content-search').press('Enter');
  await page.waitForFunction(()=>window.__calls.some(c=>c.method==='search.query'&&c.payload.query==='שלום'));
  const valid=await page.evaluate(()=>window.__calls.filter(c=>c.method==='search.query').at(-1).payload);
  assert.equal(valid.limit,200);
  await page.waitForFunction(()=>document.querySelector('#content-search-results').getAttribute('aria-busy')==='false');
  await page.screenshot({path:path.join(artifacts,'search-ui.png'),fullPage:true});
  // Exercise the packaged search UI with real keyboard and mouse events.
  await page.goto(address);
  await page.evaluate(()=>{
   const call=window.Otzaria.call.bind(window.Otzaria);
   const stored=new Map();
   window.Otzaria.call=(method,payload={})=>{
    if(method==='storage.list')return Promise.resolve([...stored.keys()]);
    if(method==='storage.remove')return Promise.resolve(stored.delete(payload.key));
    if(method==='storage.get' && stored.has(payload.key))return Promise.resolve(stored.get(payload.key));
    if(method==='storage.set'){stored.set(payload.key,structuredClone(payload.value));return Promise.resolve(true);}
    if(method==='reader.getSectionTextMap'){
     window.__calls.push({method,payload});
     const {bookId,bookUid,sectionIndex}=payload;
     const renderedText=bookUid==='alt-uid'?['לפני הקודם','פרק קודם','הלכות שבת','פרק הבא','אחרי הבא'][sectionIndex-90]:
       ['לפני','יְצִיאוֹת הַשַּׁבָּת שְׁתַּיִם שֶׁהֵן אַרְבַּע בִּפְנִים.','אחרי'][sectionIndex];
     const reply={bookId,bookUid,sectionIndex,renderedText};
     if(window.delaySection)return new Promise(resolve=>window.replySection=()=>resolve(reply));
     return Promise.resolve(reply);
    }
    if(method==='library.getBookMetadata'&&payload.bookUid==='alt-uid')
      return Promise.resolve({bookUid:'alt-uid',title:'משנה תורה',type:'text',source:'library'});
    if(method!=='search.query')return call(method,payload);
    window.__calls.push({method,payload});
    const loc={type:'text',source:'library',bookUid:'alt-uid',book:'משנה תורה',reference:'הלכות שבת, פרק ב',index:92};
    const rows=[
      {bookUid:'shabbat',type:'text',book:'משנה שבת',reference:'פרק א, משנה א',index:1,text:'יְצִיאוֹת הַשַּׁבָּת שְׁתַּיִם שֶׁהֵן אַרְבַּע בִּפְנִים.',mergedCount:2,merged:[loc]},
      {bookUid:'berachot',type:'pdf',book:'תלמוד בבלי, ברכות',reference:'דף כ ע״ב',index:17,text:'זכור את יום השבת לקדשו.'},
      {bookUid:'rambam',book:'משנה תורה',reference:'הלכות שבת, פרק ל',index:21,text:'ארבעה דברים נאמרו בשבת, שנים מן התורה ושנים מדברי סופרים.'}
    ];
    return {[Symbol.asyncIterator]:async function*(){
     const found=payload.books ? rows.filter(r=>r.bookUid===payload.books[0].bookUid) : rows;
     yield {results:found.slice(0,payload.limit),total:found.length,limit:payload.limit,offset:0,
      bookCounts:payload.includeBookCounts?rows.map(r=>({bookUid:r.bookUid,title:r.book,count:1})):undefined};
    }};
   };
  });
  await page.fill('#content-search','שבת');
  await page.press('#content-search','Enter');
  await page.waitForSelector('#content-breakdown');
  await page.screenshot({path:path.join(artifacts,'search-enhanced.png')});
  assert.equal(await page.locator('.content-result').count(),3);
  await page.focus('#content-search');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('F4');
  await page.waitForSelector('#content-preview[open]');
  assert.equal(await page.locator('#content-preview-text .content-search-highlight').count(),1);
  await page.screenshot({path:path.join(artifacts,'search-preview.png')});
  await page.click('#content-preview-next');
  assert.equal(await page.locator('#content-preview-title').textContent(),'תלמוד בבלי, ברכות');
  await page.click('#content-preview-prev');
  const sectionCalls=()=>page.evaluate(()=>window.__calls.filter(c=>c.method==='reader.getSectionTextMap').length);
  assert.equal(await sectionCalls(),0);
  await page.click('#content-preview-context');
  await page.waitForSelector('#content-context-after:not(:empty)');
  assert.equal(await page.textContent('#content-context-before'),'לפני');
  assert.equal(await sectionCalls(),3);
  await page.click('#content-preview-context');
  assert.equal(await page.textContent('#content-context-before'),'');
  await page.evaluate(()=>window.delaySection=true);
  await page.click('#content-preview-context');
  await page.waitForFunction(()=>!!window.replySection);
  await page.click('#content-preview-next');
  await page.evaluate(()=>{window.delaySection=false;window.replySection();});
  await page.click('#content-preview-context');
  assert.equal(await sectionCalls(),4);
  assert.equal(await page.textContent('#content-context-before'),'');
  await page.click('#content-preview-prev');
  await page.selectOption('#content-preview-source','1');
  await page.click('#content-preview-context');
  await page.waitForSelector('#content-context-after:not(:empty)');
  assert.equal(await page.textContent('#content-context-before'),'פרק קודם');
  assert.match(await page.textContent('#content-location-list'),/משנה שבת/);
  assert.doesNotMatch(await page.textContent('#content-location-list'),/משנה תורה/);
  await page.click('#content-before-more');
  await page.click('#content-after-more');
  assert.equal(await page.textContent('#content-context-before'),'לפני הקודם\nפרק קודם');
  assert.equal(await page.textContent('#content-context-after'),'פרק הבא\nאחרי הבא');
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.lastCopy=text;}}}));
  await page.click('#content-copy-context');
  assert.match(await page.evaluate(()=>window.lastCopy),/פרק ב[\s\S]*לפני הקודם\nפרק קודם\nהלכות שבת\nפרק הבא\nאחרי הבא/);
  await page.click('#content-preview-copy');
  assert.doesNotMatch(await page.evaluate(()=>window.lastCopy),/לפני הקודם/);
  await page.screenshot({path:path.join(artifacts,'search-context.png')});
  await page.click('#content-preview-add');
  await page.waitForSelector('#toolbarCardDialog[open]');
  assert.match(await page.textContent('#toolbarBookDetails'),/פרק ב/);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#toolbarCardDialog',{state:'hidden'});
  await page.click('#content-preview-add');
  await page.click('#toolbarCardNew');
  await page.fill('#groupName','מקורות לשיעור');
  assert.equal(await page.evaluate(()=>localStorage.getItem('home_page_cards_v1')),null);
  await page.click('#saveGroupButton');
  await page.waitForSelector('#groupDialog',{state:'hidden'});
  const sources=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('home_page_cards_v1')).cards[0].books);
  const entries=await sources();
  assert.equal(entries.length,1);
  assert.equal(entries[0].bookUid,'alt-uid');
  assert.deepEqual(entries[0].positions,[{index:92,ref:'הלכות שבת, פרק ב'}]);
  await page.click('#content-preview-add');
  await page.click('#toolbarCardList button');
  await page.waitForSelector('#groupDialog[open]');
  assert.match(await page.textContent('#card-draft-status'),/כבר/);
  await page.click('#cancelButton');
  assert.deepEqual(await sources(),entries);
  assert.equal(await page.evaluate(()=>window.__calls.filter(c=>c.method==='reader.openBook'||c.method==='reader.closeTab').length),0);
  assert.equal(await page.locator('.content-result').count(),3);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#content-preview',{state:'hidden'});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'content-search');
  await page.click('#content-collect');
  await page.locator('.collect-source').first().check();
  await page.locator('.search-preview-trigger').first().click();
  await page.selectOption('#content-preview-source','1');
  await page.click('#content-preview-collect');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('#content-collect-add').textContent.includes('(2)'));
  await page.click('#content-collect-add');
  await page.click('#toolbarCardList button');
  await page.waitForSelector('#groupDialog[open]');
  assert.match(await page.textContent('#card-draft-status'),/1/);
  await page.click('#cancelButton');
  assert.deepEqual(await sources(),entries);
  assert.equal(await page.locator('.collect-source:checked').count(),1);
  await page.click('#content-collect');
  await page.press('#content-search','F4');
  await page.click('#content-location-list button');
  await page.waitForFunction(()=>window.__calls.some(x=>x.method==='reader.openBook'&&x.payload.bookUid==='alt-uid'&&x.payload.index===92));
  await page.click('#content-breakdown');
  await page.fill('#content-filter-counts','ברכות');
  await page.click('.content-search-book-count-row');
  await page.waitForFunction(()=>document.querySelectorAll('.content-result').length===1);
  await page.click('#content-return');
  await page.waitForFunction(()=>document.querySelectorAll('.content-result').length===3);
  assert.equal(await page.inputValue('#content-filter-counts'),'ברכות');
  await page.fill('#content-search','שבת קודש');
  await page.click('#content-search-settings-button');
  await page.click('#content-search-mode [data-mode=advanced]');
  await page.click('#content-saved summary');
  await page.fill('#content-save-name','לימוד שבועי');
  await page.click('#content-save-query');
  await page.waitForSelector('#content-saved-list .content-history-query');
  await page.screenshot({path:path.join(artifacts,'search-settings.png')});
  await page.click('#content-search-settings-button');
  await page.fill('#content-search','אחר');
  await page.click('#content-search-settings-button');
  await page.click('#content-saved-list .content-history-query');
  assert.equal(await page.inputValue('#content-search'),'שבת קודש');
  await page.click('#content-apply-search');
  await page.waitForSelector('#content-breakdown');
  await page.setViewportSize({width:360,height:630});
  await page.locator('.search-preview-trigger').first().click();
  await page.waitForSelector('#content-preview[open]');
  assert.ok(await page.locator('#content-preview').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.screenshot({path:path.join(artifacts,'search-mobile.png')});
  await page.evaluate(()=>window.HomeI18n.setLanguage('en','ltr'));
  await page.getByRole('button',{name:'Add to card',exact:true}).waitFor();
  await page.getByRole('button',{name:'Expand context',exact:true}).waitFor();
  assert.ok(await page.locator('#content-preview').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.screenshot({path:path.join(artifacts,'search-mobile-en.png')});
  await page.evaluate(()=>window.HomeI18n.setLanguage('he','rtl'));
  await page.keyboard.press('Escape');
  await page.locator('#content-preview[open]').waitFor({state:'detached'});
  await page.setViewportSize({width:1024,height:780});
  const countQueries=()=>page.evaluate(()=>window.__calls.filter(c=>c.method==='search.query').length);
  const queries=await countQueries();
  await page.locator('.card-shortcut').first().press('Alt+Enter');
  await page.getByRole('menuitem',{name:'חפש בכרטיס זה'}).press('Enter');
  await page.waitForFunction(()=>document.activeElement.id==='content-search');
  assert.equal(await countQueries(),queries);
  assert.equal(await page.inputValue('#content-search'),'שבת קודש');
  assert.match(await page.getAttribute('#content-search-settings-button','data-tooltip'),/מקורות לשיעור/);
  await page.click('#content-search-submit');
  await page.waitForFunction(n=>window.__calls.filter(c=>c.method==='search.query').length>n, queries);
  assert.deepEqual(await page.evaluate(()=>window.__calls.filter(c=>c.method==='search.query').at(-1).payload.books),[{bookUid:'alt-uid'}]);
  assert.deepEqual(errors,[]);
  const report={browser:browser.version(),suite:'packaged-page-search',sourceRoot:path.basename(root),passed:true,
   scenarios:['10000-hits-demand-pages','max100-live-rows-default','eviction-and-back','keyboard-active-descendant','reader-return','cancel-pending-stream',
    'native-handoff-contract','local-regex-worker','cross-retrieval-boundary','line-index-and-opening','catastrophic-regex-terminated','opaque-file-origin-regex-worker','settings-reset-to-unfiltered-search','enter-with-invalid-hidden-settings','preview-and-merged-sources','book-breakdown-and-return','saved-search','mobile-dialog','context-race','add-merged-source','scope-from-card'],diagnostics};
  fs.writeFileSync(path.join(artifacts,'search-browser.json'),JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify({suite:report.suite,passed:true,browser:report.browser,scenarios:report.scenarios.length})+'\n');
 } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
