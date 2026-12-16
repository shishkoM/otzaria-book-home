'use strict';

// The same design validator and revision as Otzaria_Website. Only runtime
// documents participate, whether from source or a verified installation ZIP.
const fs = require('node:fs');
const path = require('node:path');
const { checkDesignCompliance } = require('otzaria-plugin-validator');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const files = new Map();
const documents = process.argv[2] ? fs.readdirSync(root, { recursive: true }) : ['index.html', 'style.css'];
for (const name of documents) {
  if (/\.(?:css|html?)$/i.test(name)) files.set(name, fs.readFileSync(path.join(root, name)));
}
if (!files.has('index.html') || !files.has('style.css')) throw new Error('Missing runtime styles or document');
const result = checkDesignCompliance(files);
console.log('Otzaria Store design check', result);
if (!result.compliant) process.exitCode = 1;
