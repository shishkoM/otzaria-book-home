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
      if (url.origin === 'https://home.test') {
        return route.fulfill({ path: path.join(root, url.pathname.slice(1)) });
      }
      if (route.request().resourceType() === 'image') images.push(url.pathname);
      if (url.origin === 'https://otzaria.org' && ['/icon.png', '/logo.webp'].includes(url.pathname)) {
        return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="12"/></svg>' });
      }
      return route.abort();
    });
    await context.addInitScript(() => {
      window.events = {};
      window.calls = [];
      window.offlineMode = false;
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
          if (method === 'app.getGrantedPermissions') return ok({permissions:['network.access']});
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
          if (method === 'network.fetchStream') return (async function* () {
            if (window.holdCatalog) await new Promise(resolve => window.releaseCatalog = resolve);
            yield { type:'response', status:200 };
            yield { type:'data',body:JSON.stringify([{pluginId:'one', image:'/icon.png'},{pluginId:'two',image:null},{pluginId:'three',image:'/unavailable.png'}]) };
          })();
          if (method === 'reader.openSearchTab' && window.failSearch) return ok(false);
          if (['reader.openSearchTab','reader.closeTab','plugin.openSelf','plugin.openOther'].includes(method)) return ok(true);
          return ok([]);
        }
      };
      window.addEventListener('DOMContentLoaded', () => window.events['plugin.boot']({
        app:{language:'he',version:location.search.includes('older')?'0.9.98.3':'0.9.99'},
        permissions:['network.access'],connectivity:{isOfflineMode:false, isOnline:true}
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
    assert.equal(await a.locator('[data-plugin-key="id:two"] img').getAttribute('src'),'https://otzaria.org/logo.webp');
    assert.ok(images.includes('/icon.png') && images.includes('/logo.webp'));
    await a.click('#homeSettingsClose');
    await a.click('#show-hidden-plugins');
    await a.waitForSelector('#hiddenPluginsGrid .hidden-plugin-preview img');
    await a.click('#hiddenPluginsCancelButton');
    await a.evaluate(()=>{
      window.offlineMode=true;
      window.events['settings.changed']({key:'key-offline-mode',newValue:true});
    });
    assert.equal(await a.locator('#plugin-shortcuts img').count(),0);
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
    assert.equal(await forced.getAttribute('title'), reason);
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
      assert.equal(await forced.getAttribute('title'),null);
      assert.equal(await savedStore(),false);
    };
    await refreshIcons(null);
    await waitForNative();
    for (const mode of ['null','empty','broken']) {
      await refreshIcons(mode);
      await waitForStore();
      assert.equal(await store.isChecked(),true);
      assert.equal(await store.isDisabled(),true);
      assert.equal(await forced.getAttribute('title'),reason);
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
    assert.equal(await forced.getAttribute('title'),reason);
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
    assert.equal(await forced.getAttribute('title'),reason);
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
    assert.deepEqual(errors,[]);
    console.log('Home settings passed: two tabs, persistence, direct search, optional network, hidden Store images, offline fallback, failed saves, older host, automatic fallback, permission changes and recovery.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
