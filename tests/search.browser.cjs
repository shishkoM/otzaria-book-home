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
       mode:'exact',regexEnabled:true,regexCaseSensitive:true,limit:100,scope:{books:[{id:1,bookId:'book',title:'ספר לבדיקה',type:'text',source:'library'}]}
      });
      return Promise.resolve(null);
     }
     if(method==='search.getOptions')return Promise.resolve({});
     if(method==='library.getBookContent')return Promise.resolve(window.__bookText.slice(payload.offset,payload.offset+payload.limit));
     if(method==='reader.openBook'||method==='reader.openSearchTab')return Promise.resolve(true);
     if(method==='reader.getCurrentState')return Promise.resolve({tabs:[]});
     if(method==='app.getGrantedPermissions')return Promise.resolve(['library.books.read','library.content.read','reader.open','history.read','search.fulltext.read']);
     if(method==='app.getLocale')return Promise.resolve({language:'he',textDirection:'rtl'});
     return Promise.resolve([]);
    }
   };
   window.addEventListener('DOMContentLoaded',()=>window.__events['plugin.boot']?.({app:{version:'0.9.98.1',language:'he',textDirection:'rtl'},permissions:['library.books.read','library.content.read','reader.open','history.read','search.fulltext.read']}));
  });
  const address=`http://127.0.0.1:${server.address().port}/index.html`;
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
  assert.deepEqual(errors,[]);
  const report={browser:browser.version(),suite:'packaged-page-search',sourceRoot:path.basename(root),passed:true,
   scenarios:['10000-hits-demand-pages','max100-live-rows-default','eviction-and-back','keyboard-active-descendant','reader-return','cancel-pending-stream',
    'native-handoff-contract','local-regex-worker','cross-retrieval-boundary','line-index-and-opening','catastrophic-regex-terminated','opaque-file-origin-regex-worker','settings-reset-to-unfiltered-search','enter-with-invalid-hidden-settings'],diagnostics};
  fs.writeFileSync(path.join(artifacts,'search-browser.json'),JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify({suite:report.suite,passed:true,browser:report.browser,scenarios:report.scenarios.length})+'\n');
 } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
