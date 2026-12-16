'use strict';
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const required = ['browser.cjs','editor-browser.cjs','runtime.browser.cjs','search.browser.cjs','settings.browser.cjs'];

function verifiedPackage(report, bytes) {
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (report?.packageSha256 !== digest || report.package !== 'book-home-0.1.5.otzplugin') {
    throw new Error('The tested package and the installation file differ');
  }
  if (!Array.isArray(report.suites) || report.suites.length !== required.length ||
      !required.every(name => report.suites.some(s => s.name === name && s.passed === true &&
        s.exitCode === 0 && s.signal === null))) throw new Error('Browser verification incomplete');
  return digest;
}

if (require.main === module) {
  const digest = verifiedPackage(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), fs.readFileSync(process.argv[3]));
  console.log('Verified browser package SHA-256', digest);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'digest=' + digest + '\n');
}
module.exports = { verifiedPackage, required };
