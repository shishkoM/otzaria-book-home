const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const from = source.indexOf('  function resolveInstalledToolIcon(');
const fn = source.slice(from, source.indexOf('\n  }', from) + 4);
const officialNames = JSON.parse(fs.readFileSync(path.join(root, 'scripts/tool-icon-names.json'), 'utf8'));
const fixture = {
  ...officialNames,
  otzaria: {
    legacy: { book_24_regular: '<svg>legacy-book</svg>' },
    current: { book_24_regular: '<svg>current-book</svg>', alef_add_24_filled: '<svg>alef</svg>' }
  }
};

function resolver(catalog) {
  const context = { window: { BOOK_HOME_TOOL_ICONS: catalog }, contentSearchHostVersion: '0.9.98.3' };
  vm.createContext(context);
  vm.runInContext(fn, context);
  return context.resolveInstalledToolIcon;
}

test('exact host names, namespace precedence, variants and old/current release mapping', () => {
  const resolve = resolver(fixture);
  assert.equal(resolve('book_24_regular').svg, fixture.otzaria.current.book_24_regular);
  assert.equal(resolve('book_24_regular', '0.9.98+801').svg, fixture.otzaria.legacy.book_24_regular);
  assert.equal(resolve('book_24_regular', '0.9.98.2+807').svg, fixture.otzaria.current.book_24_regular);
  assert.equal(resolve('otzaria:book_24_regular').kind, 'otzaria');
  assert.equal(resolve('fluent:book_24_regular').codepoint, 63742);
  assert.equal(resolve('fluent:book_24_filled').variant, 'filled');
  assert.equal(resolve('alef_addition_24_regular').name, 'alef_add_24_filled');
  assert.equal(resolve('otzaria:alef_addition_24_regular', '0.9.98'), null);
  assert.equal(resolve('puzzle_piece_24_regular').name, 'puzzle_piece_24_regular');
  assert.equal(resolve('puzzle_piece_24_regular').codepoint, 59882);
  assert.equal(resolve('otzaria:map_24_filled'), null);
  assert.equal(resolve('fluent:alef_add_24_filled'), null);
  for (const bad of ['', 'unknown_24_filled', 'constructor', 'data:image/svg+xml,foo', '../book_24_regular', 'book_24_regular.svg', ' Book_24_regular ']) {
    assert.equal(resolve(bad), null, bad);
  }
});

test('Store images are opt-in and limited to the Otzaria origin', () => {
  const context = vm.createContext({ URL, STORE_ORIGIN: 'https://otzaria.org' });
  const start = source.indexOf('  function storeIconUrl(');
  vm.runInContext(source.slice(start, source.indexOf('\n  }', start)+4), context);
  for (const image of ['//evil.invalid/icon', '/\\evil.invalid/icon', 'http://otzaria.org/a', 'https://otzaria.org.evil.invalid/a', 'data:image/png,42']) {
    assert.equal(context.storeIconUrl({image}), null);
  }
  assert.equal(context.storeIconUrl({image:'/image.png'}),'https://otzaria.org/image.png');
  assert.equal(context.storeIconUrl(null),'https://otzaria.org/logo.webp');
  assert.equal(resolver(undefined)('book_24_regular'), null);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.version, '0.1.5');
  assert.ok(manifest.permissions.includes('network.access'));
  assert.deepEqual(manifest.network, {enabled:true, required:false, allowlist:['https://otzaria.org']});
});

test('generated icon catalog covers every supported Fluent entry and released Otzaria alias', () => {
  const file = path.join(root, 'assets/tool-icons/catalog.js');
  assert.ok(fs.existsSync(file), 'run scripts/build-tool-icons.py before tests');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  const catalog = ctx.window.BOOK_HOME_TOOL_ICONS;
  const resolve = resolver(catalog);
  for (const [variant, entries] of Object.entries(officialNames.fluent)) {
    for (const [name, cp] of Object.entries(entries)) {
      const found = resolve('fluent:' + name);
      assert.equal(found?.codepoint, cp, name);
      assert.equal(found?.variant, variant, name);
    }
    assert.ok(fs.statSync(path.join(root, 'assets/tool-icons', variant + '.woff')).size > 100);
  }
  assert.ok(Object.keys(catalog.otzaria.legacy).length >= 200);
  assert.ok(Object.keys(catalog.otzaria.current).length >= 500);
  for (const [alias, canonical] of Object.entries(officialNames.aliases)) {
    assert.equal(resolve('otzaria:' + alias)?.name, canonical, alias);
  }
});
