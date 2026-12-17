const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const fn = source.slice(source.indexOf('  async function decodeToolIcon('), source.indexOf('  function renderInstalledPluginToolIcon('));
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function resolver(call, timeout = 5000) {
  const context = vm.createContext({
    window: { Otzaria: { call } }, clearTimeout, setTimeout: cb => setTimeout(cb, timeout),
    document: { createElement(tag) {
      assert.equal(tag, 'img');
      return { naturalHeight: 1, naturalWidth: 1, async decode() { if (this.src !== png) throw new Error('broken'); } };
    } }
  });
  const unwrap = source.slice(source.indexOf('  function unwrapHostResponse('), source.indexOf('  const HOME_SETTINGS_KEY'));
  vm.runInContext(unwrap + fn, context);
  return context.resolveToolIcons;
}

test('send each unmodified host name once in batches of up to 64 and preserve primary color', async () => {
  const valid = Array.from({length:130}, (_,i) => (i%2?'otzaria:':'fluent:') + 'name_' + i);
  const calls = [];
  const resolve = resolver((method, { names }) => {
    assert.equal(method, 'icons.resolve');
    calls.push(Array.from(names));
    return { success:true, data:{icons:Object.fromEntries(names.map(n => [n, png])), color:'#805438', size:96} };
  });
  const icons = await resolve([...valid, valid[1], '', null, 'x'.repeat(129)], () => true);
  assert.deepEqual(calls.map(a => a.length), [64,64,2]);
  assert.deepEqual(calls.flat(),valid);
  assert.equal(icons.size,valid.length);
  assert.equal(icons.get(valid[1]).color,'#805438');
  assert.equal(icons.get(valid[0]).src,png);
});

test('one missing or invalid glyph does not discard valid results or load arbitrary URLs', async () => {
  const entries = Object.assign(Object.create({inherited:png}),{
    book:png, missing:null, malformed:'data:image/png;base64,iVBORw0KGgoAAAAA',
    external:'https://otzaria.org/ignored', svg:'data:image/svg+xml,<svg/>', other:png
  });
  const resolve = resolver(() => ({icons:entries, color:'var(--unknown)'}));
  const icons = await resolve(['book','missing','malformed','external','svg','inherited'],()=>true);
  assert.deepEqual([...icons.keys()],['book']);
  assert.equal(icons.get('book').color,'');
});

test('reject missing, stale, failed and timed out SDK replies', async () => {
  for (const call of [
    () => undefined, () => ({}), () => ({icons:null}), () => ({icons:{book:null}}),
    () => ({success:false,error:{code:'error.not_supported'}}), () => Promise.reject(new Error('unavailable')),
    () => new Promise(()=>{})
  ]) {
    assert.equal((await resolver(call,8)(['book'],()=>true)).size,0);
  }
  let active = true;
  const resolve = resolver(() => { active = false; return {icons:{book:png}}; });
  assert.equal((await resolve(['book'],()=>active)).size,0);
});

test('regular icons and shortcuts are host-themed with transparent card interiors', () => {
  const css = fs.readFileSync(path.join(root,'style.css'),'utf8');
  const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.doesNotMatch(css + source, /HomeFluent|BOOK_HOME_TOOL_ICONS|assets\/(tool-icons|fluent-icons)|--shortcut-ink/);
  assert.match(html, /id="card-outline"[\s\S]*?<rect[^>]*fill="none"/);
  assert.doesNotMatch(html, /fill-opacity="\.07"/);
  assert.match(css,/\.plugin-shortcut-icon,\s*\.shortcut-plus\s*\{[^}]*color:\s*var\(--color-primary\)/);
  assert.match(source,/סמלי התוספים הרגילים אינם זמינים/);
});

test('Store images are limited to the Otzaria origin and network permission remains optional', () => {
  const context = vm.createContext({ URL, STORE_ORIGIN: 'https://otzaria.org' });
  const start = source.indexOf('  function storeIconUrl(');
  vm.runInContext(source.slice(start, source.indexOf('\n  }', start)+4), context);
  for (const image of ['//evil.invalid/icon', '/\\evil.invalid/icon', 'http://otzaria.org/a', 'https://otzaria.org.evil.invalid/a', 'data:image/png,42']) {
    assert.equal(context.storeIconUrl({image}), null);
  }
  assert.equal(context.storeIconUrl({image:'/image.png'}),'https://otzaria.org/image.png');
  assert.equal(context.storeIconUrl(null),'https://otzaria.org/logo.webp');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.1.5');
  assert.ok(manifest.permissions.includes('network.access'));
  assert.deepEqual(manifest.network, {enabled:true, required:false, allowlist:['https://otzaria.org']});
});

test('Store previews use the public revision and can retry the full image', () => {
  const ctx = vm.createContext({ URL, STORE_ORIGIN:'https://otzaria.org' });
  vm.runInContext(source.slice(source.indexOf('  function storeIconUrl('), source.indexOf('  function hasVisibleStorePixels(')), ctx);
  const image = '/api/plugins/abcdef0123456789abcdef01/image?key=test';
  const record = { image, updatedAt:'2026-12-16T17:00:00Z', version:'1.2' };
  const preview = new URL(ctx.storeImageUrl(record, false));
  assert.equal(preview.searchParams.get('size'), 'card');
  assert.equal(preview.searchParams.get('v'), record.updatedAt);
  assert.equal(preview.searchParams.get('version'), record.version);
  assert.notEqual(ctx.storeImageUrl({...record,version:'1.3'}, false), preview.href);
  assert.equal(preview.searchParams.get('key'), 'test');
  assert.equal(new URL(ctx.storeImageUrl(record, true)).searchParams.has('size'), false);
  assert.equal(ctx.storeImageUrl({image:'//other.invalid' + image}), null);
  assert.equal(ctx.storeImageUrl({image:'/other.png',version:'1.2'}), 'https://otzaria.org/other.png');
});

test('Store image validation rejects blank frames while preserving light and dark glyphs', () => {
  const ctx = vm.createContext({});
  vm.runInContext(source.slice(source.indexOf('  function hasVisibleStorePixels('), source.indexOf('  async function readStoreThumbnail(')), ctx);
  const pixels = new Uint8ClampedArray(96 * 96 * 4);
  assert.equal(ctx.hasVisibleStorePixels(pixels), false);
  pixels.fill(255);
  assert.equal(ctx.hasVisibleStorePixels(pixels), false);
  pixels.fill(250);
  pixels[0] = 0;
  assert.equal(ctx.hasVisibleStorePixels(pixels), false);
  pixels.fill(0);
  pixels.fill(255, 512, 1024);
  assert.equal(ctx.hasVisibleStorePixels(pixels), true);
  for (let i = 512; i < 1024; i += 4) pixels.set([12, 52, 141, 255], i);
  assert.equal(ctx.hasVisibleStorePixels(pixels), true);
});

test('saved Store thumbnails yield to new images but survive missing or older catalog entries', () => {
  const ctx = vm.createContext({});
  vm.runInContext(source.slice(source.indexOf('  function storeImageCurrent('), source.indexOf('  function validStoreCacheEntry(')),ctx);
  const now = Date.parse('2026-12-17T10:00:00Z');
  const previous = {restored:true,custom:true,revision:'r1',time:now-3000,published:Date.parse('2026-12-17')};
  const record = {image:'/same.png',updatedAt:'2026-12-17',version:'1.0'};
  assert.equal(ctx.storeImageCurrent(previous,record,'r1',now),true);
  assert.equal(ctx.storeImageCurrent(previous,{...record,version:'1.1'},'r2',now),false);
  assert.equal(ctx.storeImageCurrent(previous,{...record,updatedAt:'2026-12-16'},'older',now),true);
  assert.equal(ctx.storeImageCurrent(previous,{image:null},'none',now),true);
  assert.equal(ctx.storeImageCurrent(previous,null,'none',now),true);
  assert.equal(ctx.storeImageCurrent(previous,{image:record.image},'r1',now),false);
  assert.equal(ctx.storeImageCurrent({...previous,restored:false},{image:record.image},'r1',now),true);
  assert.equal(ctx.storeImageCurrent(previous,record,'r1',now+3600000),false);
});

test('cached data must be a bounded PNG thumbnail, never an external or temporary URL', () => {
  const ctx = vm.createContext({atob});
  vm.runInContext(source.slice(source.indexOf('  function validStoreCacheEntry('),source.indexOf('  async function displayStoreThumbnail(')),ctx);
  const good = {custom:true,revision:'r1',time:1,published:0};
  // Test the IHDR gate separately from browser decoding and pixel validation.
  const header=Buffer.from(png.split(',')[1],'base64');
  header.writeUInt32BE(96,16);
  header.writeUInt32BE(96,20);
  const encode=()=>'data:image/png;base64,'+header.toString('base64');
  assert.equal(ctx.validStoreCacheEntry({...good,src:encode()}),true);
  header.writeUInt32BE(8192,20);
  for (const src of [encode(),png,'https://otzaria.org/logo.webp','blob:removed','data:image/svg+xml,<svg/>',
    'data:image/png;base64,iVBORw0KGgo'+'A'.repeat(65536)]) {
    assert.equal(ctx.validStoreCacheEntry({...good,src}),false);
  }
});
