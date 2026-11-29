'use strict';

// Optional real-browser integration. No test-only export is shipped in the app:
// this HTTP harness injects accessors into its served copy of the actual script.
// Run: node tests/editor-browser.cjs
// Stress fixture: EDITOR_STRESS=1 node tests/editor-browser.cjs
// Use CHROMIUM_EXECUTABLE_PATH when Chromium is installed outside Playwright.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const stress = process.env.EDITOR_STRESS === '1';
const bookCount = stress ? 200 : 6;
const ruleCount = stress ? 100 : 4;

const hook = `
  const editorTestClone = cloneData;
  cloneData = (...args) => { window.__editorCloneCount += 1; return editorTestClone(...args); };
  window.__editorCloneCount = 0;
  window.__editorTest = {
    openFixture(bookCount, ruleCount) {
      const books = Array.from({length:bookCount}, (_, i) => ({id:i+1,bookId:'book-'+i,title:'ספר '+i,type:'text',positions:[{index:i}]}));
      const layoutRules = Array.from({length:ruleCount}, (_, i) => ({mode:'side',bookIndexes:[i%bookCount,(i+2)%bookCount]}));
      openCardEditor({id:'fixture',name:'Fixture',books,layoutRules});
    },
    get ruleBookIds() { return editingCardLayoutRules.map(rule => rule.bookIndexes.map(i => editingCardBooks[i]?.id).sort()); },
    flush: flushCardEditorRecovery,
    close: () => closeCardEditor({restoreSuspended:false})
  };
`;

const server = http.createServer((req, res) => {
  const filename = new URL(req.url, 'http://localhost').pathname.replace(/^\//, '') || 'index.html';
  const full = path.resolve(root, filename);
  if (!full.startsWith(`${root}${path.sep}`) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml' };
  res.setHeader('Content-Type', types[path.extname(filename)] || 'application/octet-stream');
  if (filename === 'script.js') {
    const source = fs.readFileSync(full, 'utf8');
    res.end(source.replace(/\n\}\)\(\);\s*$/, `${hook}\n})();\n`));
  } else res.end(fs.readFileSync(full));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.CHROMIUM_EXECUTABLE_PATH} : {}) });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.addInitScript(() => {
      window.__sdkCalls = [];
      window.__draftWrites = 0;
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'home_page_card_editor_drafts_v1') window.__draftWrites += 1;
        return setItem.call(this, key, value);
      };
      window.Otzaria = {
        on() {},
        call(method, payload) {
          window.__sdkCalls.push({method,payload});
          if (method === 'reader.getCurrentState') return Promise.resolve({openTabs:[]});
          if (method === 'library.getBookToc') return Promise.resolve([{text:'פרק א',index:4}]);
          if (method === 'library.listBookAltStructures') return Promise.resolve([{key:'alternative',heTitle:'חלוקה נוספת'}]);
          if (method === 'library.getBookAltToc') return Promise.resolve([{text:'חלק ב',index:12}]);
          return Promise.resolve({});
        }
      };
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    await page.waitForFunction(() => Boolean(window.__editorTest));
    await page.evaluate(({bookCount,ruleCount}) => window.__editorTest.openFixture(bookCount,ruleCount), {bookCount,ruleCount});
    assert.equal(await page.locator('#booksEditor > .book-card').count(), bookCount);
    assert.equal(await page.locator('#cardLayoutRules input[type=checkbox]').count(), 0);
    assert.equal(await page.evaluate(() => window.__sdkCalls.filter(call => /Toc|AltStructures/.test(call.method)).length), 0);

    await page.locator('#advancedCardOptionsButton').click();
    assert.equal(await page.locator('#cardLayoutRules > details').count(), ruleCount);
    assert.equal(await page.locator('#cardLayoutRules input[type=checkbox]').count(), 0);
    await page.locator('#cardLayoutRules > details > summary').nth(0).click();
    await page.waitForFunction(n => document.querySelectorAll('#cardLayoutRules input[type=checkbox]').length === n, bookCount);
    await page.locator('#cardLayoutRules > details > summary').nth(1).click();
    await page.waitForFunction(n => document.querySelectorAll('#cardLayoutRules input[type=checkbox]').length === n && document.querySelectorAll('#cardLayoutRules details[open]').length === 1, bookCount);
    assert.equal(await page.locator('#cardLayoutRules details[open]').count(), 1);

    const ruleBookIds = await page.evaluate(() => window.__editorTest.ruleBookIds);
    await page.evaluate(() => { window.__keptEditorRow = document.querySelector('#booksEditor > .book-card:nth-child(2)'); });
    await page.locator('#booksEditor > .book-card').nth(0).locator('.duplicate-book-position').click();
    assert.equal(await page.evaluate(() => window.__keptEditorRow === document.querySelector('#booksEditor > .book-card:nth-child(2)')), true);
    await page.locator('#booksEditor > .book-card').nth(0).locator('.move-book-down').click();
    assert.deepEqual(await page.evaluate(() => window.__editorTest.ruleBookIds), ruleBookIds);

    await page.evaluate(() => {
      window.__editorTest.flush(); window.__editorCloneCount = 0; window.__draftWrites = 0;
      const field = document.querySelector('#booksEditor .index-input');
      for (let i = 0; i < 20; i++) { field.value = String(100+i); field.dispatchEvent(new Event('input',{bubbles:true})); }
    });
    assert.equal(await page.evaluate(() => window.__editorCloneCount), 0);
    await page.evaluate(() => window.__editorTest.flush());
    assert.equal(await page.evaluate(() => window.__editorCloneCount), 1);
    assert.equal(await page.evaluate(() => window.__draftWrites), 1);

    await page.locator('#booksEditor .position-toc-button').first().click();
    await page.waitForFunction(() => !document.querySelector('#booksEditor .position-toc-select').classList.contains('hidden'));
    assert.equal(await page.evaluate(() => window.__sdkCalls.filter(call => call.method === 'library.getBookToc').length), 1);
    assert.equal(await page.evaluate(() => window.__sdkCalls.filter(call => call.method === 'library.getBookAltToc').length), 0);
    await page.locator('#booksEditor .position-toc-select').first().selectOption('alt:alternative');
    await page.waitForFunction(() => window.__sdkCalls.some(call => call.method === 'library.getBookAltToc'));
    await page.evaluate(() => window.__editorTest.close());
    assert.equal(await page.locator('#booksEditor > .book-card').count(), 0);
    assert.deepEqual(errors, []);
    console.log(`Editor browser integration passed (${bookCount} books, ${ruleCount} rules).`);
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
