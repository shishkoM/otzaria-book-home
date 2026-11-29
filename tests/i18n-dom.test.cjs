const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync(path.join(__dirname, '..', 'i18n.js'), 'utf8');

function setup(t) {
  const dom = new JSDOM('<!doctype html><html><head><title>דף הבית</title></head><body><main id="fixture"></main></body></html>', {
    runScripts: 'outside-only', url: 'https://book-home.test/'
  });
  const { window } = dom;
  const stats = { observes: 0, callbacks: 0 };
  const Native = window.MutationObserver;
  window.MutationObserver = class extends Native {
    constructor(callback) { super((...args) => { stats.callbacks++; callback(...args); }); }
    observe(...args) { stats.observes++; return super.observe(...args); }
  };
  window.eval(source);
  t.after(() => { window.HomeI18n.setLanguage('he'); window.close(); });
  return { window, document: window.document, api: window.HomeI18n, stats, settle: () => new Promise(resolve => window.setTimeout(resolve, 0)) };
}

test('Hebrew starts no observer and English covers nested attrs without translating book or user content', async t => {
  const { document, api, stats, settle } = setup(t);
  assert.equal(stats.observes, 0);
  document.getElementById('fixture').innerHTML = `
    <div><button title="מחק" aria-label="מחק">שמור</button><input placeholder="הקלד שם כרטיס…"></div>
    <div class="content-result-snippet">שמור <strong>מחק</strong></div>
    <div class="content-history-query">שמור</div><div class="preview-book-content">מחק</div>
    <div class="book-title" title="שמור">שמור</div><div data-i18n-skip><span>מחק</span></div>
    <select id="content-scope-card"><option value="">ללא סינון לפי כרטיס</option><option value="card-1">שמור</option></select>
    <label class="selection-item"><input type="checkbox"><span>מחק</span></label>
    <button class="content-scope-result" disabled><span>לא נמצאו ספרים או מחברים</span></button>`;
  await settle();
  assert.equal(stats.callbacks, 0);
  api.setLanguage('en');
  assert.equal(document.title, 'Home');
  assert.equal(document.querySelector('button').textContent, 'Save');
  assert.equal(document.querySelector('button').title, 'Delete');
  assert.equal(document.querySelector('input').placeholder, 'Enter card name…');
  assert.equal(document.querySelector('.content-result-snippet').textContent, 'שמור מחק');
  assert.equal(document.querySelector('.content-history-query').textContent, 'שמור');
  assert.equal(document.querySelector('.book-title').title, 'שמור');
  assert.equal(document.querySelector('.preview-book-content').textContent, 'מחק');
  assert.equal(document.querySelector('#content-scope-card option[value="card-1"]').textContent, 'שמור');
  assert.equal(document.querySelector('#content-scope-card option[value=""]').textContent, 'No card filter');
  assert.equal(document.querySelector('.selection-item span').textContent, 'מחק');
  assert.equal(document.querySelector('.content-scope-result span').textContent, 'No books or authors found');
  await settle();
  assert.equal(stats.callbacks, 0, 'initial translations do not observe themselves');
});

test('one mutation batch translates overlapping roots once, without a follow-up self loop', async t => {
  const { document, api, stats, settle } = setup(t);
  api.setLanguage('en');
  const section = document.createElement('section');
  document.getElementById('fixture').append(section);
  section.innerHTML = '<span><button title="מחק">מחק</button></span>';
  section.querySelector('button').firstChild.nodeValue = 'שמור';
  section.querySelector('button').title = 'סגור';
  await settle();
  assert.equal(section.querySelector('button').textContent, 'Save');
  assert.equal(section.querySelector('button').title, 'Close');
  assert.equal(stats.callbacks, 1);
  await settle();
  assert.equal(stats.callbacks, 1);
  api.setLanguage('he');
  assert.equal(section.querySelector('button').textContent, 'שמור');
  assert.equal(section.querySelector('button').title, 'סגור');
});

test('reused text/attrs preserve newly rendered English and dynamic Hebrew on language restoration', async t => {
  const { document, api, settle } = setup(t);
  document.getElementById('fixture').innerHTML = '<p id="text" title="מחק">שמור</p>';
  api.setLanguage('en');
  const element = document.getElementById('text');
  element.firstChild.nodeValue = 'סגור';
  element.title = 'פתח את הכרטיס שם עברי';
  await settle();
  assert.equal(element.textContent, 'Close');
  assert.equal(element.title, 'Open card שם עברי');
  element.firstChild.nodeValue = 'Application replaced this with English';
  await settle();
  api.setLanguage('he');
  assert.equal(element.textContent, 'Application replaced this with English');
  assert.equal(element.title, 'פתח את הכרטיס שם עברי');
  api.setLanguage('en');
  element.firstChild.nodeValue = 'מחק';
  element.removeAttribute('title');
  // Switch immediately, before observer delivery: stale saved sources must not
  // overwrite the new source, nor restore an attribute the renderer removed.
  api.setLanguage('he');
  assert.equal(element.textContent, 'מחק');
  assert.equal(element.hasAttribute('title'), false);
});
