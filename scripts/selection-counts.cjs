const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

function countSelectionOperations(source, total = 200, chunkSize = 20) {
  const dom = new JSDOM('<!doctype html><input id="input"><div id="list"></div>', { runScripts: 'outside-only' });
  try {
    const { window } = dom;
    const counts = { optionsReturnedByQueries: 0, optionAttributeWrites: 0 };
    const start = source.includes('  const comboboxStates =')
      ? source.indexOf('  const comboboxStates =')
      : source.indexOf('  function navigableOptionButtons(container) {');
    const stop = source.indexOf('  function readContentSettingsFromForm()', start);
    if (start < 0) throw new Error('Cannot find production selection functions');
    window.eval(`${source.slice(start, stop < 0 ? undefined : stop)}
      window.selectionProbe = { syncComboboxActiveOption, handleComboboxNavigation };`);
    window.HTMLElement.prototype.scrollIntoView = function () {};
    const list = window.document.getElementById('list');
    const input = window.document.getElementById('input');
    const querySelectorAll = list.querySelectorAll;
    list.querySelectorAll = function (...args) {
      const nodes = querySelectorAll.apply(this, args);
      counts.optionsReturnedByQueries += nodes.length;
      return nodes;
    };
    const setAttribute = window.Element.prototype.setAttribute;
    window.Element.prototype.setAttribute = function (...args) {
      if (this.tagName === 'BUTTON') counts.optionAttributeWrites++;
      return setAttribute.apply(this, args);
    };
    for (let offset = 0; offset < total; offset += chunkSize) {
      const fragment = window.document.createDocumentFragment();
      for (let index = offset; index < Math.min(total, offset + chunkSize); index++) fragment.append(window.document.createElement('button'));
      list.append(fragment);
      window.selectionProbe.syncComboboxActiveOption(input, list, -1, 'option');
    }
    const construction = { ...counts };
    window.selectionProbe.syncComboboxActiveOption(input, list, 0, 'option');
    counts.optionsReturnedByQueries = 0;
    counts.optionAttributeWrites = 0;
    window.selectionProbe.handleComboboxNavigation({ key: 'ArrowDown', preventDefault() {} }, input, list, 0, 'option');
    return { total, chunkSize, construction, arrow: { ...counts } };
  } finally { dom.window.close(); }
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const source = process.argv[2] || path.join(root, 'script.js');
  const result = {
    kind: 'deterministic-operation-counts; not CPU or RAM measurements',
    baselineCommit: '36b4cd48fafa9cf48dc720062e5d62acf658cb52',
    before: countSelectionOperations(fs.readFileSync(path.join(root, 'tests', 'fixtures', 'selection-before.js'), 'utf8')),
    after: countSelectionOperations(fs.readFileSync(source, 'utf8'))
  };
  console.log(JSON.stringify(result, null, 2));
}

module.exports = { countSelectionOperations };
