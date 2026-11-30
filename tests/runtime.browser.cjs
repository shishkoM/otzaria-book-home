// Optional integration check: npm install --no-save playwright, then
// node tests/runtime.browser.cjs. Uses the actual plugin DOM with a delayed SDK.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (fs.existsSync('/usr/lib/chromium/chromium') ? '/usr/lib/chromium/chromium' : undefined), headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.contentSearchHostVersion = '';
      window.__handlers = {};
      window.__pending = {};
      window.__calls = [];
      window.__release = (method, data) => {
        for (const { resolve, args } of (window.__pending[method] || []).splice(0)) resolve({ success: true, data: typeof data === 'function' ? data(args) : data });
      };
      const defer = (method, args) => new Promise((resolve) => {
        (window.__pending[method] ||= []).push({ resolve, args });
      });
      window.Otzaria = {
        on(event, callback) { (window.__handlers[event] ||= []).push(callback); },
        call(method, args = {}) {
          window.__calls.push({ method, args });
          if (['library.getTree', 'library.getBookMetadata', 'library.resolveRef'].includes(method)) return defer(method, args);
          if (method === 'library.findBooks') return Promise.resolve({ success: true, data: [
            { id: args.query === 'old' ? 1 : 2, bookId: args.query, title: args.query, type: 'text', source: 'library' },
            { id: 3, bookId: 'second', title: 'second', type: 'text', source: 'library' }
          ] });
          if (method === 'reader.getCurrentState') return Promise.resolve({ success: true, data: { openTabs: [] } });
          if (method === 'reader.openBook') return Promise.resolve({ success: true, data: true });
          if (method === 'storage.get') return Promise.resolve({ success: true, data: null });
          return Promise.resolve({ success: true, data: [] });
        }
      };
    });
    await page.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href);
    await page.evaluate(() => {
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: [], app: { language: 'he', version: '0.9.98' } });
    });
    await page.locator('#book-search').fill('old');
    await page.waitForFunction(() => document.querySelector('#results .result-title')?.textContent === 'old');
    assert.equal(await page.locator('#results .result-button').count(), 2, 'title identities show while reference and metadata are blocked');
    await page.locator('#book-search').press('ArrowDown');
    const selectedBefore = await page.locator('#book-search').getAttribute('aria-activedescendant');
    await page.evaluate(() => { window.__selectedNode = document.getElementById(document.getElementById('book-search').getAttribute('aria-activedescendant')); });
    await page.locator('#book-search').press('ArrowDown');
    assert.equal(await page.evaluate(() => document.getElementById('book-result-0') === window.__selectedNode), true, 'arrow navigation does not rebuild rows');
    assert.notEqual(await page.locator('#book-search').getAttribute('aria-activedescendant'), selectedBefore);
    await page.evaluate(() => window.__release('library.resolveRef', [{ id: 4, bookId: 'reference', title: 'reference', type: 'text', source: 'library', index: 17, reference: 'exact' }]));
    await page.waitForFunction(() => document.querySelectorAll('#results .result-button').length === 3);
    assert.equal(await page.locator('#book-search').getAttribute('aria-activedescendant'), 'book-result-1');
    assert.equal(await page.locator('#book-result-1 .result-title').textContent(), 'second', 'a newly resolved reference cannot move the selected book');
    await page.locator('#book-search').fill('new');
    assert.equal(await page.locator('#results .result-button').count(), 0, 'new input invalidates old Enter targets before debounce');
    await page.evaluate(() => {
      window.__release('library.getTree', { title: 'old tree', books: [] });
      window.__release('library.getBookMetadata', { categoryPath: 'old path', type: 'text' });
    });
    await page.waitForFunction(() => document.querySelector('#results .result-title')?.textContent === 'new');
    await page.locator('#book-search').press('Enter');
    await page.waitForFunction(() => window.__calls.some((call) => call.method === 'reader.openBook'));
    const opened = await page.evaluate(() => window.__calls.filter((call) => call.method === 'reader.openBook').at(-1).args);
    assert.equal(opened.id, 2);
    await page.evaluate(() => {
      window.__release('library.resolveRef', []);
      window.__release('library.getTree', { books: [] });
      window.__release('library.getBookMetadata', {});
    });
    await page.waitForFunction(() => document.getElementById('book-search').value === '');
    assert.equal(await page.locator('#results .result-button').count(), 0, 'late stages cannot repopulate after opening');
    assert.deepEqual(errors, []);
    await page.close();
    const icons = await browser.newPage({ viewport: { width: 1600, height: 2000 } });
    icons.on('pageerror', (error) => errors.push(error.message));
    await icons.route('https://otzaria.org/**', (route) => route.abort());
    await icons.addInitScript(() => {
      window.contentSearchHostVersion = '';
      window.__handlers = {};
      window.__calls = [];
      window.__probes = [];
      window.__aborts = 0;
      const installed = Array.from({ length: 30 }, (_, index) => ({ pluginId: `plugin-${index}`, name: `Plugin ${index}`, enabled: true, showInTools: true }));
      const catalog = installed.map((plugin, index) => ({ ...plugin, image: index < 20 ? `/image-${index}.webp` : null }));
      window.__installed = installed;
      window.Image = class {
        set src(value) {
          if (!value) { window.__aborts++; return; }
          this.url = value; window.__probes.push(this);
        }
        decode() { return Promise.resolve(); }
      };
      window.Otzaria = {
        on(event, callback) { (window.__handlers[event] ||= []).push(callback); },
        call(method, args = {}) {
          window.__calls.push({ method, args });
          if (method === 'plugin.listInstalled') return Promise.resolve({ success: true, data: installed });
          if (method === 'storage.get') {
            if (args.key === 'home_page_plugin_icon_catalog_v1') return Promise.resolve({ success: true, data: catalog });
            if (args.key === 'home_page_plugin_icon_last_full_refresh_v1') return Promise.resolve({ success: true, data: Date.now() });
            if (args.key === 'home_page_hidden_plugins_v1') return Promise.resolve({ success: true, data: JSON.parse(localStorage.getItem(args.key) || 'null') });
            return Promise.resolve({ success: true, data: null });
          }
          if (method === 'storage.set' && args.key === 'home_page_hidden_plugins_v1') {
            if (window.__failHiddenSave) return Promise.resolve({ success: false, error: { message: 'test failure' } });
            localStorage.setItem(args.key, JSON.stringify(args.value));
            return Promise.resolve({ success: true, data: true });
          }
          if (method === 'app.getGrantedPermissions') return Promise.resolve({ success: true, data: { permissions: ['network.access'] } });
          if (method === 'reader.getCurrentState') return Promise.resolve({ success: true, data: { openTabs: [] } });
          return Promise.resolve({ success: true, data: [] });
        }
      };
    });
    await icons.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href);
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: ['network.access'], app: { language: 'he', version: '0.9.98' } });
    });
    await icons.waitForFunction(() => window.__probes.length === 4);
    assert.equal(await icons.locator('.plugin-shortcut').count(), 30);
    const assertPlusOwnership = async (hasHiddenPlugins) => {
      assert.equal(await icons.locator('#card-shortcuts > #add-card-wrap > #add-card').count(), 1);
      assert.equal(await icons.locator('#plugin-shortcuts > #show-hidden-plugins-wrap > #show-hidden-plugins').count(), 1);
      assert.equal(await icons.locator('#add-card').isVisible(), true);
      assert.equal(await icons.locator('#show-hidden-plugins').isVisible(), hasHiddenPlugins);
    };
    await assertPlusOwnership(false);
    // Exercise the original card + menu after real boot/card storage rendering.
    await icons.locator('#add-card').click();
    assert.equal(await icons.locator('#add-card-menu').isVisible(), true);
    assert.equal(await icons.locator('[data-card-action="empty"]').isVisible(), true);
    assert.equal(await icons.locator('[data-card-action="open-books"]').isVisible(), true);
    await icons.locator('[data-card-action="empty"]').click();
    assert.equal(await icons.locator('#groupDialog').isVisible(), true);
    await icons.locator('#cancelButton').click();
    await icons.waitForFunction(() => !document.querySelector('#groupDialog').open);
    await assertPlusOwnership(false);
    assert.equal(await icons.evaluate(() => window.__calls.filter((call) => call.method === 'network.fetchStream').length), 0, 'known image:null records do not refresh the catalog within TTL');
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.suspended']) callback();
    });
    await icons.waitForFunction(() => window.__aborts === 4);
    assert.equal(await icons.evaluate(() => window.__probes.length), 4, 'suspend does not pump queued probes');
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.resumed']) callback();
    });
    await icons.waitForFunction(() => window.__probes.length === 8);
    await icons.evaluate(() => {
      for (const probe of window.__probes.slice(4, 8)) probe.onload();
    });
    await icons.waitForFunction(() => document.querySelectorAll('.plugin-loaded-image').length === 4);
    assert.equal(await icons.evaluate(() => window.__calls.filter((call) => call.method === 'network.fetchStream').length), 0);
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.suspended']) callback();
    });
    // Hidden preferences must be independent of installation/launch and the
    // image scheduler must fetch even a non-intersecting display:none tile.
    await icons.evaluate(() => localStorage.setItem('home_page_hidden_plugins_v1', JSON.stringify(['id:plugin-19'])));
    await icons.reload();
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: ['network.access'], app: { language: 'he', version: '0.9.98' } });
    });
    await icons.waitForFunction(() => document.querySelectorAll('.plugin-shortcut').length === 30);
    const hidden19 = icons.locator('.plugin-shortcut-wrap[data-plugin-key="id:plugin-19"]');
    assert.equal(await hidden19.isVisible(), false);
    await assertPlusOwnership(true);
    await icons.locator('#add-card').click();
    assert.equal(await icons.locator('#add-card-menu').isVisible(), true);
    // Plugin + must close the card menu without moving either control.
    await icons.locator('#show-hidden-plugins').click();
    assert.equal(await icons.locator('#add-card-menu').isVisible(), false);
    assert.equal(await icons.locator('#hiddenPluginsDialog').isVisible(), true);
    await icons.locator('#hiddenPluginsCancelButton').click();
    await assertPlusOwnership(true);
    await icons.waitForFunction(() => {
      for (const probe of window.__probes) {
        if (!probe.__settled && probe.onload) { probe.__settled = true; probe.onload(); }
      }
      return !!document.querySelector('.plugin-shortcut-wrap[data-plugin-key="id:plugin-19"] .plugin-loaded-image');
    });
    assert.ok(await icons.evaluate(() => window.__probes.some(p => p.url.includes('/image-19.webp'))));
    const originalHiddenIcon = await hidden19.locator('.plugin-shortcut-icon').elementHandle();
    await icons.locator('.plugin-shortcut-wrap[data-plugin-key="id:plugin-0"] .plugin-more').click();
    await icons.getByRole('menuitem', { name: 'הסתר תוסף זה' }).click();
    await icons.waitForFunction(() => document.querySelectorAll('.plugin-shortcut-wrap[data-user-hidden="true"]').length === 2);
    await icons.locator('#show-hidden-plugins').click();
    assert.equal(await icons.locator('#hiddenPluginsGrid .hidden-plugin-choice').count(), 2);
    assert.equal(await icons.locator('#hiddenPluginsGrid .hidden-plugin-preview').count(), 2);
    await icons.locator('#hiddenPluginsGrid input').nth(0).check();
    await icons.locator('#hiddenPluginsShowButton').click();
    await icons.waitForFunction(() => !document.querySelector('#hiddenPluginsDialog').open);
    assert.equal(await icons.locator('.plugin-shortcut-wrap[data-user-hidden="true"]').count(), 1);
    await icons.locator('#show-hidden-plugins').click();
    await icons.locator('#hiddenPluginsGrid input').check();
    await icons.locator('#hiddenPluginsShowButton').click();
    await icons.waitForFunction(() => !document.querySelector('#hiddenPluginsDialog').open);
    assert.equal(await icons.locator('#show-hidden-plugins').isVisible(), false);
    assert.equal(await hidden19.isVisible(), true);
    assert.equal(await originalHiddenIcon.evaluate(node => node === document.querySelector('.plugin-shortcut-wrap[data-plugin-key="id:plugin-19"] .plugin-shortcut-icon')), true);
    assert.deepEqual(await icons.evaluate(() => JSON.parse(localStorage.getItem('home_page_hidden_plugins_v1'))), []);
    await assertPlusOwnership(false);
    await icons.evaluate(() => { window.__failHiddenSave = true; });
    await icons.locator('.plugin-shortcut-wrap[data-plugin-key="id:plugin-0"] .plugin-more').click();
    await icons.getByRole('menuitem', { name: 'הסתר תוסף זה' }).click();
    await icons.waitForFunction(() => document.querySelector('#plugin-action-snack')?.textContent.includes('לא ניתן לשמור'));
    assert.equal(await icons.locator('.plugin-shortcut-wrap[data-user-hidden="true"]').count(), 0);
    await icons.evaluate(() => { window.__failHiddenSave = false; });
    await icons.locator('.plugin-shortcut-wrap[data-plugin-key="id:plugin-0"] .plugin-more').click();
    await icons.getByRole('menuitem', { name: 'הסתר תוסף זה' }).click();
    await icons.waitForFunction(() => document.querySelectorAll('.plugin-shortcut-wrap[data-user-hidden="true"]').length === 1);
    await icons.reload();
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: ['network.access'], app: { language: 'he', version: '0.9.98' } });
    });
    await icons.waitForFunction(() => document.querySelector('.plugin-shortcut-wrap[data-plugin-key="id:plugin-0"][data-user-hidden="true"]'));
    await icons.evaluate(() => {
      window.__installed.splice(0, 1);
      for (const callback of window.__handlers['plugin.resumed']) callback();
    });
    await icons.waitForFunction(() => !document.querySelector('.plugin-shortcut-wrap[data-plugin-key="id:plugin-0"]'));
    await assertPlusOwnership(false);
    await icons.close();
    assert.deepEqual(errors, []);
    console.log('Runtime browser integration passed: early/stable finder results, immediate cancellation, exact opening; image concurrency 4, suspend abort/resume and negative catalog TTL; hidden plugin persistence, background icon loading, multi-selection, save failure and uninstall; card + ownership, card creation and independent + menus.');
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
