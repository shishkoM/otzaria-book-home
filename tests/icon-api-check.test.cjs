'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkIconApi } = require('../scripts/check-icon-api.cjs');

function fixture({ merged = false, items = [], methods = [], fields = '', offline = false, baseline = true } = {}) {
  return async url => {
    if (url.endsWith('/commits/dev')) return Response.json({sha:'1'.repeat(40)});
    if (url.endsWith('/issues/7433')) return Response.json({state:'open'});
    if (url.startsWith('https://raw.')) assert.ok(url.includes('/'+'1'.repeat(40)+'/'));
    if (url.endsWith('/pulls/7434')) return Response.json({ merged });
    if (url.includes('/search/issues')) return Response.json({ items });
    if (url.endsWith('/spec.json')) return offline ? new Response('', { status: 503 })
      : Response.json({ apiMethods: ['plugin.listInstalled', ...methods], undocumentedApiMethods: [],
        methodPermissions:{'icons.resolve':'app.info.read'}, baselinePermissions:baseline?['app.info.read']:[] });
    if (url.endsWith('/plugin_bridge_adapter.dart')) {
      return new Response("case 'listInstalled': return fonts();\ncase 'other':\n" +
        "case 'listInstalled':\nreturn {'pluginId': id, 'toolTabIconName': name," + fields + "};\ncase 'other':");
    }
    throw new Error('Unexpected URL');
  };
}

test('legacy name-only SDK has no published icon method', async () => {
  assert.deepEqual(await checkIconApi(fixture()), { found: [], unavailable: [] });
});

test('identify the original merge, a related PR, a new SDK method or new installed icon fields independently', async () => {
  for (const change of [{ merged: true }, { items: [{number: 8001}] },
    { methods: ['icons.resolve'] }, { methods: ['ui.getToolGlyphs'] }, { fields: "'toolTabIconPng': data" }]) {
    const result = await checkIconApi(fixture(change));
    assert.deepEqual(result.unavailable, []);
    assert.equal(result.found.length, 1);
  }
});

test('a failed lookup is inconclusive and does not hide another successful check', async () => {
  assert.deepEqual(await checkIconApi(fixture({ offline: true, merged: true })),
    { found: ['PR #7434 merged'], unavailable: ['sdk'] });
});

test('merged resolver is expected only with baseline permission and unchanged fields', async () => {
  for (const [change, expected] of [[{},true], [{baseline:false},false], [{merged:false},false],
    [{methods:[]},false], [{fields:"'toolTabIconPng': data"},false],
    [{methods:['icons.resolve','ui.getToolGlyphs']},false], [{items:[{number:8001}]},false]]) {
    const evidence = {};
    await checkIconApi(fixture({merged:true,methods:['icons.resolve'],...change}),evidence);
    assert.equal(evidence.expectedResolver,expected);
  }
});
