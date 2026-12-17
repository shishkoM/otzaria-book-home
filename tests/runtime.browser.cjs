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
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: [], app: { language: 'he', version: '0.9.98.3' } });
    });
    await page.evaluate(() => {
      const input = document.querySelector('#book-search');
      input.focus();
      input.value = 'cancelled';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await page.waitForTimeout(260);
    assert.equal(await page.evaluate(() => window.__calls.some(c=>c.method==='library.findBooks' && c.args.query==='cancelled')), false);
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
    await page.waitForFunction(() => window.__pending['library.getBookMetadata']?.length);
    await page.evaluate(() => window.__release('library.getBookMetadata',args=>({...args,categoryPath:'fresh-path'})));
    await page.waitForFunction(()=>document.querySelector('#book-result-0 .result-details')?.textContent.includes('fresh-path'));
    assert.equal(await page.evaluate(() => document.getElementById('book-result-0') === window.__selectedNode),true,'metadata updates the same DOM node');
    assert.equal(await page.locator('#book-search').getAttribute('aria-activedescendant'),'book-result-1');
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
      const iconNames = ['book_24_regular', 'fluent:book_24_regular', 'map_24_filled', 'otzaria:book_24_regular', 'puzzle_piece_24_regular', 'unknown_24_regular'];
      const installed = Array.from({ length: 30 }, (_, index) => ({ pluginId: `plugin-${index}`, name: `Plugin ${index}`, toolTabIconName: iconNames[index % iconNames.length], enabled: true, showInTools: true }));
      const catalog = installed.map((plugin, index) => ({ ...plugin, image: index < 20 ? `/image-${index}.webp` : null }));
      window.__installed = installed;
      const storage = new Map();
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
          if (method === 'icons.resolve') {
            const icons = {};
            const color = window.iconColor || '#805438';
            for (const name of args.names) {
              if (name.startsWith('unknown')) { icons[name] = null; continue; }
              const canvas = document.createElement('canvas');
              canvas.width = canvas.height = 96;
              const ctx = canvas.getContext('2d');
              ctx.strokeStyle = color;
              ctx.lineWidth = 6;
              const inset = 8 + name.length % 16;
              ctx.strokeRect(inset, 12, 96 - inset * 2, 72);
              icons[name] = canvas.toDataURL();
            }
            return Promise.resolve({ success: true, data: { color, icons, size: 96 } });
          }
          if (method === 'plugin.listInstalled') return Promise.resolve({ success: true, data: installed });
          if (method === 'storage.get') {
            if (args.key === 'home_page_cards_v1') return Promise.resolve({ success: true, data: storage.get(args.key) || null });
            if (args.key === 'home_page_plugin_icon_catalog_v1') return Promise.resolve({ success: true, data: catalog });
            if (args.key === 'home_page_plugin_icon_last_full_refresh_v1') return Promise.resolve({ success: true, data: Date.now() });
            if (args.key === 'home_page_preferences_v1') return Promise.resolve({ success: true, data: {showAll:false} });
            if (args.key === 'home_page_hidden_plugins_v1') return Promise.resolve({ success: true, data: JSON.parse(localStorage.getItem(args.key) || 'null') });
            return Promise.resolve({ success: true, data: null });
          }
          if (method === 'storage.list') return Promise.resolve({ success:true, data:[...storage.keys()] });
          if (method === 'storage.remove') return Promise.resolve({ success:true, data:storage.delete(args.key) });
          if (method === 'storage.set' && args.key === 'home_page_hidden_plugins_v1') {
            if (window.__failHiddenSave) return Promise.resolve({ success: false, error: { message: 'test failure' } });
            localStorage.setItem(args.key, JSON.stringify(args.value));
            return Promise.resolve({ success: true, data: true });
          }
          if (method === 'storage.set') {
            storage.set(args.key, structuredClone(args.value));
            return Promise.resolve({ success:true, data:true });
          }
          if (method === 'app.getGrantedPermissions') return Promise.resolve({ success: true, data: { permissions: ['network.access'] } });
          if (method === 'reader.getCurrentState') return Promise.resolve({ success: true, data: { openTabs: [] } });
          return Promise.resolve({ success: true, data: [] });
        }
      };
    });
    await icons.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href);
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: ['network.access'], app: { language: 'he', version: '0.9.98.3' } });
    });
    await icons.waitForFunction(() => document.querySelectorAll(".plugin-shortcut").length === 30);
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
    await icons.waitForSelector('.plugin-shortcut-icon[data-icon-source="otzaria"]');
    assert.equal(await icons.locator('script[src="assets/tool-icons/catalog.js"]').count(), 0);
    const batches = await icons.evaluate(() => window.__calls.filter(c => c.method === 'icons.resolve').map(c => c.args.names));
    assert.deepEqual(batches, [['book_24_regular', 'fluent:book_24_regular', 'map_24_filled', 'otzaria:book_24_regular', 'puzzle_piece_24_regular', 'unknown_24_regular']]);
    await icons.evaluate(() => document.fonts.ready);
    const frame = icons.locator('.plugin-shortcut-icon').first();
    assert.equal(await frame.evaluate(n => getComputedStyle(n).borderTopWidth), '0px');
    assert.equal(await frame.evaluate(n => getComputedStyle(n).backgroundColor), 'rgba(0, 0, 0, 0)');
    const iconData = await icons.locator('.plugin-shortcut-icon').evaluateAll(nodes => nodes.slice(0, 6).map(node => ({
      source: node.dataset.iconSource, name: node.dataset.iconName,
      color: getComputedStyle(node.firstElementChild).color,
      background: getComputedStyle(node.firstElementChild).backgroundColor,
      mask: getComputedStyle(node.firstElementChild).maskImage
    })));
    assert.deepEqual(iconData.map(x => x.source), ['otzaria','otzaria','otzaria','otzaria','otzaria','initial']);
    assert.deepEqual(iconData.slice(0, 5).map(x => x.name), batches[0].slice(0, 5));
    assert.ok(iconData[0].mask.includes('data:image/png;base64,'));
    assert.notEqual(iconData[0].mask, iconData[1].mask);
    assert.equal(iconData[0].background, 'rgb(128, 84, 56)');
    assert.equal(await icons.locator('input[name=storeIcons]').isChecked(), false);
    await icons.evaluate(() => {
      window.iconColor = '#d4ab8a';
      for (const cb of window.__handlers['theme.changed']) cb({mode:'dark', colorScheme:{primary:window.iconColor}});
    });
    assert.equal(await icons.locator('.plugin-native-icon').first().evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(212, 171, 138)');
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.suspended']) callback();
      for (const callback of window.__handlers['plugin.resumed']) callback();
    });
    assert.equal(await icons.evaluate(() => window.__probes.length), 0);
    assert.equal(await icons.evaluate(() => window.__calls.filter(call => call.method === 'network.fetchStream' || call.args?.key?.startsWith('home_page_plugin_icon_')).length), 0);
    // Hidden preferences and both plus buttons must preserve their ownership.
    await icons.evaluate(() => localStorage.setItem('home_page_hidden_plugins_v1', JSON.stringify(['id:plugin-19'])));
    await icons.reload();
    await icons.evaluate(() => {
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: ['network.access'], app: { language: 'he', version: '0.9.98.3' } });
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
    await hidden19.locator('.plugin-native-icon').waitFor({state:'attached'});
    assert.equal(await icons.evaluate(() => window.__probes.length), 0);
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
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: ['network.access'], app: { language: 'he', version: '0.9.98.3' } });
    });
    await icons.waitForFunction(() => document.querySelector('.plugin-shortcut-wrap[data-plugin-key="id:plugin-0"][data-user-hidden="true"]'));
    await icons.evaluate(() => {
      window.__installed.splice(0, 1);
      for (const callback of window.__handlers['plugin.resumed']) callback();
    });
    await icons.waitForFunction(() => !document.querySelector('.plugin-shortcut-wrap[data-plugin-key="id:plugin-0"]'));
    await assertPlusOwnership(false);
    const changed = icons.locator('.plugin-shortcut-wrap[data-plugin-key="id:plugin-1"] .plugin-shortcut-icon');
    const beforeChange = await changed.elementHandle();
    await icons.evaluate(() => {
      window.__installed.find(p => p.pluginId === 'plugin-1').toolTabIconName = 'fluent:home_24_filled';
      for (const callback of window.__handlers['plugin.resumed']) callback();
    });
    await icons.waitForFunction(() => document.querySelector('[data-plugin-key="id:plugin-1"] .plugin-shortcut-icon')?.dataset.iconName === 'fluent:home_24_filled');
    assert.equal(await beforeChange.evaluate(node => node === document.querySelector('[data-plugin-key="id:plugin-1"] .plugin-shortcut-icon')), true);
    assert.equal(await icons.evaluate(() => window.__calls.filter(call => call.method === 'network.fetchStream' || call.args?.key?.startsWith('home_page_plugin_icon_')).length), 0);

    // Match the two rows after reload, including initials that share a first letter.
    await icons.evaluate(() => {
      localStorage.setItem('home_page_cards_v1', JSON.stringify(
        ['דף יומי', 'דיני שבת', 'הלכה', 'כרטיסעםשםארוךמאודשאינומכילרווחים', 'פרשת השבוע']
          .map((name, index) => ({ id: String(index + 1), name, books: [] }))
      ));
      localStorage.setItem('home_page_hidden_plugins_v1', JSON.stringify(['id:plugin-0']));
    });
    await icons.reload();
    await icons.evaluate(() => {
      window.__installed.splice(6);
      for (const callback of window.__handlers['plugin.boot']) callback({ permissions: [], app: { language: 'he', version: '0.9.98.3' } });
    });
    await icons.waitForSelector('.card-shortcut-icon svg');
    await icons.waitForSelector('#show-hidden-plugins');
    await assertPlusOwnership(true);
    const initials = icons.locator('#card-shortcuts .card-initials');
    assert.deepEqual(await initials.allTextContents(), ['די', 'דש', 'ה', 'כ', 'פ']);
    for (const [id, label] of [['add-card', 'הוסף כרטיס'], ['show-hidden-plugins', 'הצגת תוספים מוסתרים']]) {
      const control = icons.locator('#' + id);
      assert.equal((await control.textContent()).trim(), '', 'icon only, no caption');
      assert.equal(await control.getAttribute('aria-label'), label);
      assert.equal(await control.getAttribute('data-tooltip'), label);
      assert.equal(await control.locator('.shortcut-plus[aria-hidden="true"]').count(), 1);
    }
    const cardFrames = await icons.locator('#card-shortcuts use').evaluateAll(
      nodes => nodes.map(node => node.getBBox().width));
    assert.equal(cardFrames.length, 6);
    assert.ok(cardFrames.every(width => width === 32), 'all cards and the add button use the same outline');
    const pluginAdd = icons.locator('#show-hidden-plugins svg.shortcut-plus');
    const pluginShapes = await pluginAdd.evaluate(svg => Array.from(svg.children, shape => {
      const { x, y, width, height } = shape.getBBox();
      return { tag: shape.localName, x, y, width, height };
    }));
    assert.deepEqual(pluginShapes, [
      { tag: 'rect', x: 4, y: 7.5, width: 32, height: 25 },
      { tag: 'path', x: 13.5, y: 13.5, width: 13, height: 13 }
    ], 'one card with a centered plus and no back card');
    await pluginAdd.click();
    assert.equal(await icons.locator('#hiddenPluginsDialog').isVisible(), true);
    assert.equal(await icons.locator('#add-card-menu').isVisible(), false);
    await icons.locator('#hiddenPluginsCancelButton').click();
    await assertPlusOwnership(true);
    for (const mode of ['light', 'dark', 'alternate', 'full-dark']) {
      const dark = mode.endsWith('dark');
      const primary = dark ? '#d4ab8a' : mode === 'alternate' ? '#126182' : '#805438';
      const expected = dark ? 'rgb(212, 171, 138)' : mode === 'alternate' ? 'rgb(18, 97, 130)' : 'rgb(128, 84, 56)';
      await icons.evaluate(({dark, primary, mode}) => {
        window.iconColor = primary;
        for (const cb of window.__handlers['theme.changed']) cb({
          mode:dark?'dark':'light', radius:8, spacing:{smd:12,lg:24},
          surfaces:{panel:dark?'#201e1b':'#f5ece5'},
          colorScheme:{primary, onSurface:dark?'#fff5ec':'#181311',
            ...(mode==='dark'?{}:{onSurfaceVariant:dark?'#eee0d5':'#463b33',surface:dark?'#211e1a':'#fffaf4',
              surfaceContainerHighest:dark?'#403a37':'#eee0d5',outline:dark?'#bcafa7':'#736257',
              onPrimary:dark?'#402100':'#ffffff',primaryContainer:dark?'#633512':'#ffdbc9'})}
        });
      }, {dark, primary, mode});
      await icons.focus('#book-search');
      const contrast = await icons.evaluate(() => {
        const rgb = css => css.match(/[\d.]+/g).map(Number);
        const over = ([r,g,b,a=1],bg) => [r,g,b].map((v,i)=>v*a + bg[i]*(1-a));
        const bg = n => n ? over(rgb(getComputedStyle(n).backgroundColor),bg(n.parentElement)) : [255,255,255];
        const lum = c => c.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
          .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],.05);
        const ratio = (fg,b) => Math.max(lum(fg)/lum(b), lum(b)/lum(fg));
        const field = document.querySelector('#book-search').closest('.search-field');
        const panel = bg(field.parentElement);
        return [...['#search-help','.reference-personal-books','#book-search','#content-search'].map(selector=>{
          const el = document.querySelector(selector);
          const color = getComputedStyle(el,el.matches('input')?'::placeholder':null).color;
          return ratio(over(rgb(color),bg(el)),bg(el));
        }),ratio(over(rgb(getComputedStyle(field).outlineColor),panel),panel)];
      });
      console.log('Text and focus contrast',mode,contrast.map(n=>n.toFixed(2)));
      assert.ok(contrast.every((v,i)=>v >= (i===4?3:4.5)));
      await icons.waitForSelector('#plugin-shortcuts .plugin-native-icon:visible');
      assert.equal(await icons.locator('#plugin-shortcuts .plugin-native-icon').count(), 5);
      assert.equal(await icons.locator('#plugin-shortcuts .plugin-native-icon:visible').count(), 4);
      const colors = await icons.locator('.card-shortcut-icon, .card-initials, .shortcut-plus, .plugin-native-icon').evaluateAll(
        nodes => nodes.map(node => getComputedStyle(node).color));
      assert.deepEqual([...new Set(colors)], [expected]);
      const fills = await icons.locator('#card-outline rect, #show-hidden-plugins .shortcut-plus rect').evaluateAll(
        nodes => nodes.map(node => getComputedStyle(node).fill));
      assert.deepEqual(fills, ['none','none']);
      assert.equal(await icons.locator('.card-initials').first().evaluate(n => getComputedStyle(n).backgroundColor), 'rgba(0, 0, 0, 0)');
      if (process.env.TEST_ARTIFACT_DIR) {
        await icons.locator('.home-main-column').screenshot({path:path.join(process.env.TEST_ARTIFACT_DIR, 'icons-' + mode + '.png')});
      }
    }
    const metrics = await icons.evaluate(() => ['.card-shortcut', '.plugin-shortcut-wrap:not(.hidden) button', '#add-card', '#show-hidden-plugins']
      .map(selector => {
        const button = document.querySelector(selector);
        const rect = button.getBoundingClientRect();
        const icon = button.firstElementChild.getBoundingClientRect();
        return [rect.width, icon.width, icon.height, icon.top - rect.top, icon.left - rect.left];
      }));
    for (const metric of metrics) assert.deepEqual(metric, metrics[0], 'equal shortcut widths, icon sizes and offsets');

    await icons.locator('.card-shortcut').first().press('Alt+Enter');
    await icons.getByRole('menuitem', { name: 'הסתרה מדף הבית' }).click();
    await assertPlusOwnership(true);
    await icons.locator('#add-card').press('Enter');
    const storedVisibility = () => icons.evaluate(async () =>
      (await window.Otzaria.call('storage.get',{key:'home_page_cards_v1'})).data.cards[0].hiddenFromHome);
    assert.equal(await storedVisibility(),true);
    await icons.locator('#show-hidden-card-menu-item').click();
    assert.equal(await icons.locator('#hiddenCardsGrid .card-initials').textContent(), 'די');
    await icons.locator('#hiddenCardsGrid input').check();
    await icons.locator('#hiddenCardsShowButton').click();
    await icons.waitForFunction(() => !document.querySelector('#hiddenCardsDialog').open);
    assert.equal(await initials.count(), 5);
    assert.equal(await storedVisibility(),false);
    await assertPlusOwnership(true);

    await icons.setViewportSize({ width: 336, height: 800 });
    for (const lang of ['he', 'en']) {
      await icons.evaluate(lang => window.HomeI18n.setLanguage(lang), lang);
      for (const selector of ['#add-card', '#show-hidden-plugins']) {
        const control = icons.locator(selector);
        assert.equal((await control.textContent()).trim(), '');
        assert.equal(await control.getAttribute('data-tooltip'), await control.getAttribute('aria-label'));
      }
      await icons.locator('#add-card').press('Enter');
      const menu = await icons.locator('#add-card-menu').boundingBox();
      assert.ok(menu && menu.x >= 0 && menu.x + menu.width <= 336, 'wrapped menu fits ' + lang);
      assert.equal(await icons.locator('[data-card-action="empty"]:focus').count(), 1);
      await icons.keyboard.press('Escape');
      assert.equal(await icons.locator('#add-card:focus').count(), 1);
    }
    await icons.close();
    assert.deepEqual(errors, []);
    console.log('Runtime browser integration passed: early/stable finder results, immediate cancellation, exact opening; host PNGs, theme colors, clear cards and no Store traffic; hidden plugin persistence, resolved icons, multi-selection, save failure and uninstall; card + ownership, card creation and independent + menus.');
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
