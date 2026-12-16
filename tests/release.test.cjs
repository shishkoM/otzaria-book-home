'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { verifiedPackage, required } = require('../scripts/verify-release.cjs');

test('release accepts exactly the package examined by every successful suite', () => {
  const bytes = Buffer.from('test-package');
  const report = {
    packageSha256: createHash('sha256').update(bytes).digest('hex'),
    package: 'book-home-0.1.5.otzplugin',
    suites: required.map(name=>({name, passed:true, exitCode:0, signal:null}))
  };
  assert.equal(verifiedPackage(report,bytes),report.packageSha256);
  assert.throws(()=>verifiedPackage(report, Buffer.from('changed')));
  for (const change of [{passed:false},{exitCode:1},{signal:'SIGTERM'},{name:required[1]}]) {
    const copy = structuredClone(report);
    Object.assign(copy.suites[0],change);
    assert.throws(()=>verifiedPackage(copy, bytes));
  }
  report.suites.pop();
  assert.throws(()=>verifiedPackage(report,bytes));
});

test('release is gated on main, successful prerequisites and matching evidence', () => {
  const workflow=fs.readFileSync(path.join(__dirname,'..','.github','workflows','verify.yml'),'utf8');
  const gate=workflow.split('  publish:\n')[1].split('    runs-on:')[0];
  assert.match(gate,/github.ref == 'refs\/heads\/main'/);
  assert.match(gate,/!cancelled\(\)/);
  assert.doesNotMatch(gate,/skipped|failure|\|\| needs/);
  for (const name of ['deterministic','browser','webview']) assert.ok(gate.includes("needs."+name+".result == 'success'"));
  assert.match(gate,/needs.browser.outputs.digest == needs.deterministic.outputs.digest/);
  assert.match(workflow,/github.event_name == 'pull_request'/);
  assert.equal(workflow.match(/run: npm run check/g).length,1);
  assert.match(workflow,/--only-shell chromium/);
});
