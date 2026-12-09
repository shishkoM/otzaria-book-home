const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');

test('the two search fields are consecutive keyboard stops; secondary controls remain clickable', () => {
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'));
  try {
    const doc = dom.window.document;
    const personal = doc.getElementById('include-personal-reference-books');
    const submit = doc.getElementById('content-search-submit');
    const reference = personal.form.querySelector('input[type="search"]');
    const content = doc.getElementById('content-search');
    const controls = [...doc.querySelectorAll('input, button, select, textarea, a[href], [tabindex]')];
    const between = controls.slice(controls.indexOf(reference), controls.indexOf(content) + 1);
    assert.deepEqual(between.filter(el => el.tabIndex >= 0 && !el.disabled), [reference, content]);
    assert.equal(personal.tabIndex, -1);
    assert.equal(submit.tabIndex, -1);
    assert.equal(personal.checked, true);
    personal.closest('label').click();
    assert.equal(personal.checked, false);
    let submitted = false;
    submit.form.addEventListener('submit', event => {
      event.preventDefault();
      submitted = true;
    });
    submit.click();
    assert.equal(submitted, true);
  } finally {
    dom.window.close();
  }
});
