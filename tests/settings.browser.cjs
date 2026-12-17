'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1024, height: 740 } });
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    // Synthetic, shared WebView origin. No network requests leave this fixture.
    const images = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (['https://home.test','http://127.0.0.1:38380'].includes(url.origin)) {
        return route.fulfill({ path: path.join(root, url.pathname.slice(1)) });
      }
      if (route.request().resourceType() === 'image') images.push(url.pathname);
      if (url.origin === 'https://otzaria.org' && ['/icon.png', '/logo.webp'].includes(url.pathname)) {
        return route.fulfill({ headers:{'Access-Control-Allow-Origin':'*'}, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="12"/></svg>' });
      }
      return route.abort();
    });
    await context.addInitScript(() => {
      window.events = {};
      window.calls = [];
      window.offlineMode = location.search.includes('offline');
      if (location.search.includes('cache-test')) {
        const now = Date.now;
        Date.now = () => now() + 640000;
        window.holdCatalog = location.search.includes('hold');
      }
      const recovery = location.search.includes('recovery');
      const permissions = recovery ? ['network.access', 'fs.user_files.read'] : ['network.access'];
      if (recovery) {
        window.revision = location.search.includes('newer') ? 3 : location.search.includes('cache-test') ? 2 : 1;
        window.requests = [];
        window.revoked = [];
        localStorage.setItem('sdk:home_page_preferences_v1',JSON.stringify({showAll:false}));
      }
      window.denied = location.search.includes('denied');
      if (location.search.includes('no-icons')) window.iconFailure = 'unsupported';
      const plugins = ['one', 'two', 'three'].map(pluginId => ({pluginId, name:pluginId, toolTabIconName:'book_24_regular'}));
      window.Otzaria = {
        on(name, fn) { window.events[name] = fn; },
        call(method, args = {}) {
          window.calls.push({ method, args });
          const ok = data => Promise.resolve({success:true,data});
          if (method === 'storage.get') {
            if (args.key === 'home_page_hidden_plugins_v1') return ok(['id:one']);
            return ok(JSON.parse(localStorage.getItem('sdk:' + args.key) || 'null'));
          }
          if (method === 'storage.set') {
            if (window.failWrite) return ok(false);
            localStorage.setItem('sdk:' + args.key, JSON.stringify(args.value));
            return ok(true);
          }
          if (method === 'app.getConnectivity') return ok({ isOfflineMode:window.offlineMode, hasNetwork:true, isOnline:!window.offlineMode });
          if (method === 'app.getGrantedPermissions') return ok({permissions});
          if (method === 'plugin.listInstalled') return ok(plugins);
          if (method === 'icons.resolve' && window.iconFailure === 'unsupported') {
            return Promise.resolve({success:false,error:{code:'error.not_supported',message:'icons.resolve'}});
          }
          if (method === 'icons.resolve' && window.iconFailure === 'empty') return ok({ icons: {} });
          if (method === 'icons.resolve' && window.iconFailure === 'null') return ok({ icons: {book_24_regular:null} });
          if (method === 'icons.resolve' && window.iconFailure === 'broken') return ok({icons:{book_24_regular:'data:image/png;base64,iVBORw0KGgoAAAAA'}});
          if (method === 'icons.resolve' && window.iconFailure === 'delayed') {
            return new Promise(resolve => { window.releaseIcons = () => resolve({success:true,data:{icons:{}}}); });
          }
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
          if (method === 'reader.getCurrentState') return ok({ openTabs:[{toolId:'book-home',isSelf:false},{toolId:'book-home',isSelf:true},{toolId:'two'}] });
          if (method === 'plugin.setNewTabPage') return ok(!window.denied);
          if (method === 'search.getOptions') return ok({});
          if (method === 'network.fetchFile') {
            if (!window.revision) return Promise.resolve({success:false,error:{code:'error.not_supported'}});
            window.requests.push(args.url);
            const path = new URL(args.url).pathname;
            let kind = 'blue', delay = false;
            if (path.endsWith('/image')) {
              const count = window.requests.filter(url => new URL(url).pathname === path &&
                new URL(url).searchParams.get('v') === String(window.revision)).length;
              if (window.revision === 1) {
                kind = count === 1 ? 'white' : 'green';
                delay = count === 2;
              } else if (window.revision === 2) {
                kind = ['clear','broken'][count - 1] || 'purple';
              } else delay = true;
            } else if (path === '/unavailable.png' && window.requests.filter(url=>url === args.url).length === 1) {
              kind = 'broken';
            }
            const token = kind + '-' + window.requests.length;
            const file = {token, url:'http://127.0.0.1:38381/f/book-home/' + token};
            if (!delay) return ok(file);
            return new Promise(resolve => {
              window.releaseImage = () => { window.releaseImage = null; resolve(ok(file)); };
            });
          }
          if (method === 'fs.revokeFile') { window.revoked.push(args.token); return ok(true); }
          if (method === 'network.fetchStream') return (async function* () {
            if (location.search.includes('catalog-retry') && !window.catalogFailed) {
              window.catalogFailed = true;
              yield {type:'response', status:503};
              return;
            }
            if (window.holdCatalog) await new Promise(resolve => window.releaseCatalog = resolve);
            yield { type:'response', status:200 };
            const first = recovery ? { pluginId:'one', image:'/api/plugins/abcdef0123456789abcdef01/image',
              version:String(window.revision) } : {pluginId:'one',image:'/icon.png'};
            if (location.search.includes('missing')) first.image = null;
            yield { type:'data',body:JSON.stringify([first,{pluginId:'two',image:null},{pluginId:'three',image:'/unavailable.png'}]) };
          })();
          if (method === 'reader.openSearchTab' && window.failSearch) return ok(false);
          if (['reader.openSearchTab','reader.closeTab','plugin.openSelf','plugin.openOther'].includes(method)) return ok(true);
          return ok([]);
        }
      };
      window.addEventListener('DOMContentLoaded', () => window.events['plugin.boot']({
        app:{language:'he',version:location.search.includes('older')?'0.9.98.3':'0.9.99'},
        permissions,connectivity:{isOfflineMode:false, isOnline:true}
      }));
    });
    const home = 'https://home.test/index.html';
    const a = await context.newPage();
    const b = await context.newPage();
    await Promise.all([a.goto(home), b.goto(home)]);
    const count = method => a.evaluate(m => window.calls.filter(c=>c.method===m).length, method);
    const registration = () => a.evaluate(() => window.calls.findLast(c=>c.method==='plugin.setNewTabPage')?.args);
    const toggle = async (name, value) => {
      await a.locator('#homeSettingsDialog input[name="' + name + '"]').setChecked(value);
      await a.waitForFunction(({name,value}) => JSON.parse(localStorage.getItem('sdk:home_page_preferences_v1')||'{}')[name] === value, {name,value});
    };
    await a.waitForSelector('#open-new-home');
    // These tooltips are drawn inside the WebView, never via native title UI.
    await a.bringToFront();
    const tooltip = a.locator('#home-tooltip');
    async function hoverTip(control, message) {
      await control.hover();
      await tooltip.waitFor({state:'visible'});
      assert.equal(await tooltip.textContent(),message);
      const [trigger, popup] = await Promise.all([control.boundingBox(), tooltip.boundingBox()]);
      const size = a.viewportSize();
      assert.ok(trigger && popup);
      assert.ok(popup.x >= 0 && popup.y >= 0 && popup.x + popup.width <= size.width + 1 &&
        popup.y + popup.height <= size.height + 1, 'tooltip stays inside the viewport');
      assert.ok(popup.x < trigger.x + trigger.width && popup.x + popup.width > trigger.x,
        'tooltip is horizontally anchored to its trigger');
      assert.ok(Math.abs(popup.y - (trigger.y + trigger.height)) <= 9 ||
        Math.abs(trigger.y - (popup.y + popup.height)) <= 9, 'tooltip is directly above or below');
      assert.equal(await control.getAttribute('title'),null);
      assert.ok((await control.getAttribute('aria-describedby')).includes('home-tooltip'));
      return popup;
    }
    const shortcut = a.locator('#plugin-shortcuts .plugin-shortcut--launchable').first();
    await shortcut.waitFor();
    await a.waitForSelector('#plugin-shortcuts [data-icon-source=otzaria]');
    const shortcutText = await shortcut.getAttribute('data-tooltip');
    const theme = (mode, cs) => a.evaluate(({mode,cs})=>window.events['theme.changed']({
      mode,colorScheme:cs,radius:8,typography:{uiFont:'system-ui, sans-serif'}
    }),{mode,cs});
    const light = {primary:'#805438',surfaceContainerHigh:'#eee1d4',onSurface:'#30251c',outlineVariant:'#beafa3'};
    const dark = {primary:'#d4ab8a',surfaceContainerHigh:'#3b332e',onSurface:'#eee5da',outlineVariant:'#726259'};
    const appearance = () => tooltip.evaluate(node=>{
      const style=getComputedStyle(node);
      return [style.backgroundColor,style.color,style.borderTopColor,style.borderRadius,style.pointerEvents];
    });
    await theme('light',light);
    await hoverTip(shortcut,shortcutText);
    assert.deepEqual(await appearance(),['rgb(238, 225, 212)','rgb(48, 37, 28)','rgb(190, 175, 163)','8px','none']);
    await theme('dark',dark);
    await tooltip.waitFor({state:'visible'});
    assert.deepEqual(await appearance(),['rgb(59, 51, 46)','rgb(238, 229, 218)','rgb(114, 98, 89)','8px','none']);
    await a.evaluate(()=>window.HomeI18n.setLanguage('en'));
    await a.waitForFunction(()=>document.querySelector('#home-tooltip').textContent.startsWith('Open '));
    await a.keyboard.press('Escape');
    await tooltip.waitFor({state:'hidden'});
    assert.equal(await shortcut.getAttribute('aria-describedby'),null);
    await a.evaluate(()=>window.HomeI18n.setLanguage('he'));
    await theme('light',light);

    // Only the words of the heading should show this tip, not the entire row.
    const heading = a.locator('#cards-title');
    const cardsHelp = 'כרטיסי לימוד חכמים עם חיפוש, תוכן עניינים, גיבוי, תיקון קישורים';
    assert.equal(await heading.textContent(),'הכרטיסים שלי');
    assert.equal(await heading.evaluate(node=>node.tabIndex),-1);
    await hoverTip(heading,cardsHelp);
    assert.deepEqual(await appearance(),['rgb(238, 225, 212)','rgb(48, 37, 28)','rgb(190, 175, 163)','8px','none']);
    if (process.env.TEST_ARTIFACT_DIR) {
      await a.screenshot({path:path.join(process.env.TEST_ARTIFACT_DIR,'cards-heading-light.png')});
    }
    await theme('dark',dark);
    assert.deepEqual(await appearance(),['rgb(59, 51, 46)','rgb(238, 229, 218)','rgb(114, 98, 89)','8px','none']);
    await a.mouse.move(0,100);
    await tooltip.waitFor({state:'hidden'});
    await a.evaluate(()=>window.HomeI18n.setLanguage('en'));
    await hoverTip(heading,'Smart study cards with search, a table of contents, backup and link repair');
    await a.mouse.move(0,100);
    await tooltip.waitFor({state:'hidden'});
    await a.evaluate(()=>window.HomeI18n.setLanguage('he'));
    await a.setViewportSize({width:340,height:600});
    await heading.scrollIntoViewIfNeeded();
    await hoverTip(heading,cardsHelp);
    assert.equal(await tooltip.evaluate(node=>node.scrollHeight<=node.clientHeight),true);
    if (process.env.TEST_ARTIFACT_DIR) {
      await a.screenshot({path:path.join(process.env.TEST_ARTIFACT_DIR,'cards-heading-dark.png')});
    }
    await a.mouse.move(0,100);
    await tooltip.waitFor({state:'hidden'});
    await theme('light',light);
    console.log('Cards heading hover passed in Hebrew and English, light and dark themes, and a narrow window.');

    // Check all viewport edges and wrapping at a narrow WebView size.
    await a.setViewportSize({width:340,height:420});
    await a.evaluate(()=>{
      for(const [i,x,y] of [[0,0,0],[1,312,0],[2,0,392],[3,312,392]]) {
        const button=document.createElement('button');
        button.id='tooltip-edge-'+i;
        button.textContent='+';
        button.dataset.tooltip='Long tooltip message '.repeat(8).trim();
        button.style.cssText='position:fixed;z-index:1000;width:28px;height:28px;left:'+x+'px;top:'+y+'px;padding:0';
        document.body.append(button);
      }
    });
    for(let i=0;i<4;i++) {
      const edge=a.locator('#tooltip-edge-'+i);
      await a.mouse.move(170,210);
      await hoverTip(edge,(await edge.getAttribute('data-tooltip')));
      await a.keyboard.press('Escape');
      await tooltip.waitFor({state:'hidden'});
    }
    // The pending or visible tooltip is cleared if its anchor is removed.
    await a.mouse.move(170,210);
    await hoverTip(a.locator('#tooltip-edge-3'),(await a.locator('#tooltip-edge-3').getAttribute('data-tooltip')));
    await a.evaluate(()=>document.querySelectorAll('[id^=tooltip-edge-]').forEach(b=>b.remove()));
    await tooltip.waitFor({state:'hidden'});
    await a.setViewportSize({width:1024,height:740});
    await a.mouse.move(0,100);
    await hoverTip(a.locator('#home-settings'),'הגדרות דף הבית');
    await a.evaluate(()=>window.events['plugin.suspended']());
    await tooltip.waitFor({state:'hidden'});
    await a.evaluate(()=>window.events['plugin.resumed']());
    await a.waitForSelector('#home-settings');
    if (process.env.TEST_ARTIFACT_DIR) {
      await a.mouse.move(0,100);
      await hoverTip(shortcut,await shortcut.getAttribute('data-tooltip'));
      await a.screenshot({path:path.join(process.env.TEST_ARTIFACT_DIR,'themed-tooltip.png')});
      await a.mouse.move(0,100);
    }
    assert.equal(await a.locator('body [title]').count(),0);
    console.log('Themed tooltips: host colors, English/Hebrew, four viewport edges, wrapping, anchor removal, dismissal and suspend passed.');

    await a.waitForSelector('[data-icon-source=otzaria]');
    assert.deepEqual(await registration(),{enabled:true,newTab:true});
    assert.equal(await a.locator('.plugin-shortcut:visible').count(),3);
    assert.equal(await a.locator('.plugin-more:visible').count(),0);
    assert.equal(await count('network.fetchStream'),0);
    await a.click('#home-settings');
    assert.deepEqual(await a.locator('[role=switch]').evaluateAll(nodes=>nodes.map(node=>node.checked)),[true,true,false,true,false]);
    await toggle('newHome',false);
    assert.deepEqual(await registration(),{enabled:true,newTab:false});
    await b.locator('#open-new-home').waitFor({state:'hidden'});
    await toggle('closeHome',false);
    await toggle('nativeSearch',true);
    await toggle('showAll',false);
    await a.click('#homeSettingsClose');
    await b.waitForSelector('#show-hidden-plugins');
    assert.equal(await a.locator('.plugin-shortcut:visible').count(),2);
    assert.equal(await a.locator('#add-card').isVisible(),true);
    await a.evaluate(()=>window.events['plugin.page_opened']({source:'newTabButton'}));
    assert.equal(await count('plugin.openSelf'),0);
    await a.fill('#content-search','שלום');
    await a.press('#content-search','Enter');
    await a.waitForFunction(()=>window.calls.some(c=>c.method==='reader.openSearchTab'));
    await a.click('#content-search-submit');
    await a.waitForFunction(()=>window.calls.filter(c=>c.method==='reader.openSearchTab').length===2);
    assert.equal(await count('search.query'),0);
    assert.equal(await count('reader.closeTab'),0);
    await b.close();
    await a.reload();
    await a.waitForSelector('#show-hidden-plugins');
    assert.deepEqual(await registration(),{enabled:true,newTab:false});
    await a.click('#home-settings');
    assert.deepEqual(await a.locator('[role=switch]').evaluateAll(nodes=>nodes.map(node=>node.checked)),[false,false,true,false,false]);
    await a.evaluate(()=>window.offlineMode=true);
    await toggle('storeIcons',true);
    assert.equal(await count('network.fetchStream'),0);
    assert.deepEqual(images, []);
    await a.evaluate(()=>{
      window.offlineMode=false;
      window.events['settings.changed']({key:'key-offline-mode',newValue:false});
    });
    await a.waitForFunction(()=>document.querySelectorAll('[data-icon-source=store]').length===2);
    assert.match(await a.locator('[data-plugin-key="id:two"] img').getAttribute('src'), /^data:image\/png;base64,/);
    assert.equal(await a.evaluate(() => window.calls.some(c => c.method === 'network.fetchFile' && c.args.url === 'https://otzaria.org/logo.webp')), true);
    assert.ok(images.includes('/icon.png') && images.includes('/logo.webp'));
    await a.click('#homeSettingsClose');
    await a.click('#show-hidden-plugins');
    await a.waitForSelector('#hiddenPluginsGrid .hidden-plugin-preview img');
    await a.click('#hiddenPluginsCancelButton');
    await a.evaluate(()=>{
      window.offlineMode=true;
      window.events['settings.changed']({key:'key-offline-mode',newValue:true});
    });
    assert.equal(await a.locator('#plugin-shortcuts img').count(),2);
    await a.evaluate(()=>{
      window.offlineMode=false;
      window.events['settings.changed']({key:'key-offline-mode',newValue:false});
    });
    await a.waitForFunction(()=>document.querySelectorAll('[data-icon-source=store]').length===2);
    await a.evaluate(()=>window.events['plugin.permissions_changed']({permissions:[]}));
    assert.equal(await a.locator('#plugin-shortcuts img').count(),0);
    await a.click('#home-settings');
    await toggle('storeIcons',false);
    assert.equal(await a.locator('input[name=storeIcons]').isDisabled(),true);
    await toggle('closeHome',true);
    await toggle('newHome',true);
    assert.deepEqual(await registration(),{enabled:true,newTab:true});
    await a.evaluate(()=>window.events['plugin.page_opened']({source:'newTabButton',newTabCreated:true}));
    assert.equal(await count('plugin.openSelf'),0);
    await a.evaluate(()=>window.failWrite=true);
    await a.click('input[name=showAll]');
    await a.waitForSelector('#homeSettingsStatus.error');
    assert.equal(await a.locator('input[name=showAll]').isChecked(),false);
    await a.keyboard.press('Escape');
    await a.waitForSelector('#open-new-home');
    await a.evaluate(()=>window.failSearch=true);
    await a.fill('#content-search','שלום');
    await a.click('#content-search-submit');
    await a.waitForFunction(()=>document.querySelector('#content-search-status').textContent.includes('לא ניתן'));
    assert.equal(await count('reader.closeTab'),0);
    await a.evaluate(()=>window.failSearch=false);
    await a.click('#content-search-submit');
    await a.waitForFunction(()=>window.calls.some(c=>c.method==='reader.closeTab' && c.args.index===1));
    // A host without the icon API must force only the effective preference.
    await a.evaluate(() => { window.failWrite=false; window.iconFailure='unsupported'; window.events['plugin.permissions_changed']({permissions:['network.access']}); });
    const forced = a.locator('#home-store-row');
    const store = a.locator('input[name=storeIcons]');
    const reason = 'סמלי התוספים הרגילים אינם זמינים';
    const savedStore = () => a.evaluate(() => JSON.parse(localStorage.getItem('sdk:home_page_preferences_v1')).storeIcons);
    const waitForStore = () => a.waitForFunction(()=>document.querySelectorAll('#plugin-shortcuts [data-icon-source=store]').length===2);
    await waitForStore();
    await a.click('#home-settings');
    await forced.hover();
    assert.equal(await a.locator('#home-store-reason').innerText(), reason);
    assert.equal(await forced.getAttribute('data-tooltip'), reason);
    await a.mouse.move(0,100);
    await hoverTip(forced,reason);
    // Older embedded engines can render the same tooltip without Popover.
    await a.mouse.move(0,100);
    await tooltip.waitFor({state:'hidden'});
    await a.evaluate(()=>{window.originalShowPopover=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'showPopover'); Object.defineProperty(HTMLElement.prototype,'showPopover',{configurable:true,value:undefined});});
    await forced.hover();
    await tooltip.waitFor({state:'visible'});
    assert.equal(await tooltip.textContent(),reason);
    const fallbackBox=await tooltip.boundingBox();
    const modalBox=await a.locator('#homeSettingsDialog').boundingBox();
    assert.ok(fallbackBox.x>=modalBox.x && fallbackBox.y>=modalBox.y &&
      fallbackBox.x+fallbackBox.width<=modalBox.x+modalBox.width+1 &&
      fallbackBox.y+fallbackBox.height<=modalBox.y+modalBox.height+1);
    await a.evaluate(()=>Object.defineProperty(HTMLElement.prototype,'showPopover',window.originalShowPopover));

    assert.equal(await forced.evaluate(node => getComputedStyle(node).filter), 'grayscale(1)');
    assert.equal(await store.isChecked(), true);
    assert.equal(await store.isDisabled(), true);
    // Playwright's locator.click waits for an enabled control. Send a real
    // mouse click at the disabled switch instead and verify it stays locked.
    const box = await store.boundingBox();
    await a.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await store.isChecked(), true);
    await toggle('closeHome',false);
    assert.equal(await savedStore(),false);
    assert.equal(await a.locator('[data-plugin-key="id:one"] [data-icon-source=store]').count(),1);
    assert.equal(await a.locator('[data-plugin-key="id:three"] [data-icon-source=initial]').count(),1);
    if (process.env.TEST_ARTIFACT_DIR) await a.screenshot({path:path.join(process.env.TEST_ARTIFACT_DIR,'store-forced.png')});
    await a.evaluate(()=>window.events['plugin.permissions_changed']({permissions:[]}));
    await a.waitForFunction(()=>document.querySelectorAll('#plugin-shortcuts [data-icon-source=initial]').length===3);
    assert.equal(await store.isChecked(),true);
    assert.equal(await store.isDisabled(),true);
    assert.match(await a.locator('#home-store-hint').textContent(), /גישה לרשת/);
    const imageCount = images.length;
    const beforeOffline = await count('network.fetchStream');
    const checks = await count('icons.resolve');
    await a.evaluate(()=>{
      window.offlineMode=true;
      window.events['plugin.permissions_changed']({permissions:['network.access']});
    });
    await a.waitForFunction(n=>window.calls.filter(c=>c.method==='icons.resolve').length>n, checks);
    assert.equal(await count('network.fetchStream'),beforeOffline);
    assert.equal(images.length,imageCount);
    await a.evaluate(()=>{
      window.offlineMode=false;
      window.events['settings.changed']({key:'key-offline-mode',newValue:false});
    });
    await waitForStore();
    const refreshIcons = mode => a.evaluate(value => {
      window.iconFailure=value;
      window.events['theme.changed']({mode:'light',colorScheme:{primary:'#805438'}});
    },mode);
    const waitForNative = async () => {
      await a.waitForFunction(()=>document.querySelectorAll('#plugin-shortcuts [data-icon-source=otzaria]').length===3);
      assert.equal(await store.isDisabled(),false);
      assert.equal(await store.isChecked(),false);
      assert.equal(await forced.getAttribute('data-tooltip'),null);
      assert.equal(await savedStore(),false);
    };
    await refreshIcons(null);
    await waitForNative();
    for (const mode of ['null','empty','broken']) {
      await refreshIcons(mode);
      await waitForStore();
      assert.equal(await store.isChecked(),true);
      assert.equal(await store.isDisabled(),true);
      assert.equal(await forced.getAttribute('data-tooltip'),reason);
      await refreshIcons(null);
      await waitForNative();
    }
    await refreshIcons('delayed');
    await a.waitForFunction(()=>typeof window.releaseIcons==='function');
    await refreshIcons(null);
    await a.evaluate(()=>window.releaseIcons());
    await waitForNative();
    await toggle('storeIcons',true);
    await waitForStore();
    await refreshIcons('unsupported');
    await a.waitForFunction(()=>document.querySelector('#home-store-row.store-forced'));
    await refreshIcons(null);
    await a.waitForFunction(()=>!document.querySelector('input[name=storeIcons]').disabled);
    assert.equal(await store.isChecked(),true);
    assert.equal(await savedStore(),true);
    assert.equal(await a.locator('#plugin-shortcuts [data-icon-source=store]').count(),2);
    await toggle('storeIcons',false);
    await waitForNative();

    // First launch in a release preceding #7434, with no stored preferences.
    await a.evaluate(()=>localStorage.removeItem('sdk:home_page_preferences_v1'));
    await a.goto(home+'?no-icons');
    await waitForStore();
    await a.click('#home-settings');
    assert.equal(await store.isDisabled(),true);
    assert.equal(await store.isChecked(),true);
    assert.equal(await forced.getAttribute('data-tooltip'),reason);
    assert.equal(await a.evaluate(()=>localStorage.getItem('sdk:home_page_preferences_v1')), null);
    // Upgrade from the experimental build 47. Its obsolete switch must
    // neither block fallback nor overwrite the user's normal Store setting.
    await a.evaluate(() => localStorage.setItem('sdk:home_page_preferences_v1',
      JSON.stringify({showAll:false,storeIcons:false,autoStoreIcons:false})));
    await a.goto(home+'?no-icons&upgrade');
    await waitForStore();
    await a.click('#home-settings');
    assert.equal(await a.locator('input[name=autoStoreIcons]').count(),0);
    assert.equal(await store.isChecked(),true);
    assert.equal(await store.isDisabled(),true);
    assert.equal(await forced.getAttribute('data-tooltip'),reason);
    assert.equal(await savedStore(),false);
    assert.equal(await a.locator('[data-plugin-key="id:one"] [data-icon-source=store]').count(),1);
    await refreshIcons(null);
    await waitForNative();
    await toggle('closeHome',false);
    const upgraded = await a.evaluate(()=>JSON.parse(localStorage.getItem('sdk:home_page_preferences_v1')));
    assert.equal(Object.hasOwn(upgraded,'autoStoreIcons'),false);
    assert.equal(upgraded.storeIcons,false);
    assert.equal(upgraded.showAll,false);
    await a.evaluate(()=>localStorage.removeItem('sdk:home_page_preferences_v1'));
    await a.goto(home+'?denied');
    await a.click('#home-settings');
    await a.waitForSelector('#home-registration-error');
    await a.evaluate(()=>{ window.denied=false; window.holdCatalog=true; });
    await a.click('#home-registration-retry');
    await a.locator('#home-registration').waitFor({state:'hidden'});
    assert.equal(await a.locator('#plugin-action-snack.visible').count(),0);
    const beforeLate = images.length;
    await toggle('storeIcons',true);
    await a.waitForFunction(()=>!!window.releaseCatalog);
    await a.evaluate(()=>window.events['plugin.permissions_changed']({permissions:[]}));
    await a.evaluate(()=>window.releaseCatalog());
    await a.waitForSelector('[data-icon-source=otzaria]');
    assert.equal(images.length,beforeLate);
    await toggle('storeIcons',false);
    await a.goto(home+'?older');
    await a.click('#home-settings');
    assert.deepEqual(await registration(),{enabled:true});
    assert.equal(await a.locator('input[name=newHome]').isDisabled(),true);
    assert.equal(await a.locator('#open-new-home').isVisible(),false);
    await a.setViewportSize({width:340,height:430});
    assert.equal(await a.locator('#homeSettingsDialog').evaluate(n=>n.scrollWidth<=n.clientWidth),true);
    await a.setViewportSize({width:1024,height:740});
    await a.goto(home+'?no-icons&catalog-retry');
    await waitForStore();
    await a.waitForFunction(()=>window.calls.filter(c=>c.method==='network.fetchStream').length===2);
    assert.equal(await count('network.fetchStream'), 2);

    // Emulate Otzaria's scoped temporary-file server, without relying on CORS
    // at the Store. Delay the successful replacement until the dialog is open.
    await a.route('http://127.0.0.1:38381/f/book-home/**', route => {
      const kind = new URL(route.request().url()).pathname.split('/').pop().split('-')[0];
      const headers = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Private-Network':'true' };
      const shape = kind === 'clear' ? '' : '<rect width="32" height="32" fill="' + kind + '"/>';
      return route.fulfill({ headers, contentType:'image/svg+xml', body:kind === 'broken' ? 'damaged' :
        '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">' + shape + '</svg>' });
    });
    await a.goto('http://127.0.0.1:38380/index.html?no-icons&recovery');
    const firstIcon = a.locator('#plugin-shortcuts [data-plugin-key="id:one"] .plugin-shortcut-icon');
    const stableIcon = a.locator('#plugin-shortcuts [data-plugin-key="id:two"] img');
    const preview = a.locator('#hiddenPluginsGrid .hidden-plugin-preview img');
    await a.waitForFunction(() => window.revoked?.length >= 3);
    assert.equal(await firstIcon.getAttribute('data-icon-source'), 'initial');
    assert.equal(await firstIcon.textContent(), 'o');
    await stableIcon.waitFor({state:'attached'});
    await a.click('#show-hidden-plugins');
    assert.equal(await preview.count(), 0);
    await a.waitForFunction(() => !!window.releaseImage);
    assert.equal(await count('network.fetchStream'), 1);
    assert.equal(await firstIcon.locator('img').count(), 0);
    await a.evaluate(() => window.releaseImage());
    await preview.waitFor();
    await a.waitForFunction(() => document.querySelectorAll('#plugin-shortcuts [data-icon-source=store]').length === 3);
    const firstGood = await firstIcon.locator('img').getAttribute('src');
    assert.match(firstGood, /^data:image\/png;base64,/);
    assert.equal(await preview.getAttribute('src'), firstGood);
    assert.equal(await a.evaluate(() => window.requests.filter(url=>url.includes('logo.webp')).length), 1);
    const attempts = await a.evaluate(() => window.requests.filter(url=>url.includes('/image?')));
    assert.deepEqual(attempts.map(url => new URL(url).searchParams.get('size')), ['card',null]);
    assert.ok(attempts.every(url => new URL(url).searchParams.get('v') === '1'));
    // A newer revision on the same URL returns transparent and corrupt data.
    // Keep the old image in both places until a valid replacement is decoded.
    await a.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 310000;
      window.revision = 2;
      window.events['plugin.page_opened']({});
    });
    await a.waitForFunction(() => window.revoked.length >= 7);
    assert.equal(await firstIcon.locator('img').getAttribute('src'), firstGood);
    assert.equal(await preview.getAttribute('src'), firstGood);
    await a.waitForFunction(old => document.querySelector('#hiddenPluginsGrid .hidden-plugin-preview img')?.src !== old, firstGood);
    assert.equal(await preview.getAttribute('src'), await firstIcon.locator('img').getAttribute('src'));
    assert.equal(await a.evaluate(() => window.requests.filter(url=>url.includes('logo.webp')).length), 1);
    // Revoking access while the SDK is returning a file cancels the update.
    await a.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 310000;
      window.revision = 3;
      window.events['plugin.page_opened']({});
    });
    await a.waitForFunction(() => !!window.releaseImage);
    await a.evaluate(() => {
      window.events['plugin.permissions_changed']({permissions:['fs.user_files.read']});
      window.releaseImage();
    });
    await a.waitForFunction(() => window.revoked.length >= 9);
    assert.equal(await a.locator('#plugin-shortcuts img, #hiddenPluginsGrid img').count(), 0);
    assert.equal(await a.evaluate(() => window.requests.length === window.revoked.length), true);
    console.log('Store recovery passed: white, transparent, corrupt, retries, same URL revision, hidden previews and revocation.');
    // A new WebView has no DOM, temporary URL or in-memory thumbnail from
    // its predecessor. Only the SDK storage survives in this fixture.
    const cacheHome = 'http://127.0.0.1:38380/index.html?no-icons&recovery&cache-test';
    const firstKey = 'sdk:home_page_store_thumbnail_v1:id:one';
    const savedIcon = () => a.evaluate(k => JSON.parse(localStorage.getItem(k)), firstKey);
    const visibleIcon = () => firstIcon.locator('img').getAttribute('src');
    const purple = (await savedIcon()).src;
    assert.notEqual(purple, firstGood);
    assert.match(purple, /^data:image\/png;base64,/);
    assert.equal((await savedIcon()).revision.includes('"2"'), true);
    await a.goto(cacheHome+'&offline');
    await a.waitForFunction(()=>document.querySelectorAll('#plugin-shortcuts [data-icon-source=store]').length===3);
    assert.equal(await visibleIcon(),purple);
    assert.equal(await count('network.fetchStream'),0);
    assert.equal(await count('network.fetchFile'),0);
    await a.click('#show-hidden-plugins');
    assert.equal(await preview.getAttribute('src'),purple);
    await a.click('#hiddenPluginsCancelButton');
    // The catalog check may be slow. The previous version is available now.
    await a.goto(cacheHome+'&hold');
    await a.waitForFunction(()=>!!window.releaseCatalog);
    assert.equal(await visibleIcon(),purple);
    await a.evaluate(()=>window.releaseCatalog());
    // An unversioned URL is rechecked. Neither version 2 nor the shared
    // logo should be downloaded again when the catalog is unchanged.
    await a.waitForFunction(()=>window.requests.some(url=>url.endsWith('/unavailable.png')));
    assert.equal(await a.evaluate(()=>window.requests.some(url=>url.includes('/image?') || url.endsWith('/logo.webp'))),false);
    assert.equal(await visibleIcon(),purple);
    await a.goto(cacheHome+'&newer');
    await a.waitForFunction(()=>!!window.releaseImage);
    assert.equal(await visibleIcon(),purple);
    assert.equal((await savedIcon()).src,purple);
    await a.evaluate(()=>window.releaseImage());
    await a.waitForFunction(({key,old})=>JSON.parse(localStorage.getItem(key)).src !== old,{key:firstKey,old:purple});
    const blue = (await savedIcon()).src;
    assert.equal(await visibleIcon(),blue);
    // A catalog outage, lack of an image and a damaged local thumbnail
    // must not replace the last working image with a white square.
    await a.goto(cacheHome+'&catalog-retry');
    await a.waitForFunction(()=>window.catalogFailed);
    assert.equal(await visibleIcon(),blue);
    await a.goto(cacheHome+'&missing');
    await a.waitForFunction(()=>window.requests.some(url=>url.endsWith('/unavailable.png')));
    assert.equal(await visibleIcon(),blue);
    assert.equal((await savedIcon()).src,blue);
    await a.evaluate(key=>{
      const value=JSON.parse(localStorage.getItem(key));
      const empty=document.createElement('canvas');
      empty.width=empty.height=96;
      const ctx=empty.getContext('2d');
      ctx.fillStyle='white';
      ctx.fillRect(0,0,96,96);
      localStorage.setItem(key, JSON.stringify({...value,src:empty.toDataURL()}));
    },firstKey);
    await a.goto(cacheHome+'&newer');
    await a.waitForFunction(()=>!!window.releaseImage);
    assert.equal(await firstIcon.getAttribute('data-icon-source'),'initial');
    await a.evaluate(()=>window.releaseImage());
    await a.waitForFunction(({key,src})=>JSON.parse(localStorage.getItem(key)).src===src,{key:firstKey,src:blue});
    assert.equal(await visibleIcon(),blue);
    // Turning off Store mode still takes precedence over a warm cache.
    await a.goto(cacheHome.replace('no-icons&','')+'&offline');
    await a.waitForSelector('#plugin-shortcuts [data-plugin-key="id:two"] [data-icon-source=otzaria]');
    assert.equal(await a.locator('#plugin-shortcuts [data-icon-source=otzaria]:visible').count(),2);
    assert.equal(await firstIcon.getAttribute('data-icon-source'),'otzaria');
    assert.equal(await firstIcon.isVisible(),false);
    await a.click('#show-hidden-plugins');
    await a.waitForSelector('#hiddenPluginsGrid .hidden-plugin-preview[data-icon-source=otzaria] .plugin-native-icon');
    assert.equal(await a.locator('#plugin-shortcuts [data-icon-source=store]').count(),0);
    assert.equal(await count('network.fetchFile'),0);
    console.log('Store cache passed: restart, offline, hidden, slow/failed catalog, changed/unchanged versions, invalid PNG and native mode.');
    assert.deepEqual(errors,[]);
    console.log('Home settings passed: two tabs, persistence, direct search, optional network, hidden Store images, offline fallback, failed saves, older host, automatic fallback, permission changes and recovery.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
