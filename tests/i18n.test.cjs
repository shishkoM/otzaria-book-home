const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

// Execute the actual dictionary and string translator without a fake DOM.
// Mutation behavior and DOM retention are covered by the real-browser suite.
const source = fs.readFileSync(path.join(__dirname, '..', 'i18n.js'), 'utf8');
const prefix = source.slice(0, source.indexOf('  function shouldSkip(element) {'));
const translator = vm.runInNewContext(`${prefix}\n return {
  translateText, normalizeLanguage, setLanguage: value => { lang = normalizeLanguage(value); }
}; })();`);

test('UI translation preserves unknown Hebrew, markup-like text and book names inside known messages', () => {
  translator.setLanguage('en-US');
  assert.equal(translator.translateText('  שמור  '), '  Save  ');
  assert.equal(translator.translateText('מחבר: ספר לדוגמה'), 'Author: ספר לדוגמה');
  assert.equal(translator.translateText('פתח את הכרטיס כרטיס שמור'), 'Open card כרטיס שמור');
  assert.equal(translator.translateText('<span>שמור</span>'), '<span>שמור</span>');
  assert.equal(translator.translateText('קטע ספר שלא מופיע במילון'), 'קטע ספר שלא מופיע במילון');
});

test('language normalization and toggling do not reinterpret already translated UI strings', () => {
  assert.equal(translator.normalizeLanguage('english'), 'en');
  assert.equal(translator.normalizeLanguage('he-IL'), 'he');
  translator.setLanguage('he');
  assert.equal(translator.translateText('שמור'), 'שמור');
  translator.setLanguage('en');
  assert.equal(translator.translateText('Save'), 'Save');
  assert.equal(translator.translateText('העמוד הבא'), 'Next page');
  assert.equal(translator.translateText('העמוד הקודם'), 'Previous page');
});

test('bounded-search, paging, draft and TOC messages have English equivalents', () => {
  translator.setLanguage('en');
  const samples = [
    ['עמוד 2 · 100 תוצאות בעמוד', 'Page 2 · 100 results on this page'],
    ['מחפש בכל סדרי המילים (2/24)…', 'Searching word orders (2/24)…'],
    ['קבוצה 2 · 4 ספרים', 'Group 2 · 4 books'],
    ['אפשר להוסיף עד 50 מיקומים לספר.', 'You can add up to 50 positions per book.'],
    ['תוכן עניינים אינו זמין עבור “ספר שמור”.', 'No table of contents is available for “ספר שמור”.'],
    ['התקבלו 12 תוצאות חלקיות; החיפוש הופסק לפני השלמתו.', 'Received 12 partial results; search stopped before completion.']
  ];
  for (const [source, expected] of samples) assert.equal(translator.translateText(source), expected);
  assert.equal(translator.translateText('נמצאו 1,000 תוצאות · 3 קבוצות · התוצאות חלקיות בגלל מגבלת החיפוש'),
    'Found 1,000 results · 3 groups · Results are partial because a search limit was reached');
  assert.equal(translator.translateText('לסריקת Regex ללא מילה מילולית, בחר ספרים בלי מסננים נוספים, או פתח את החיפוש באוצריא.'),
    'For a Regex scan without a literal word, select books without additional filters, or open search in Otzaria.');
});

test('user names and corrected query text keep middle dots and replacement metacharacters verbatim', () => {
  translator.setLanguage('en');
  assert.equal(translator.translateText('פתח את הכרטיס $& $` $\''), 'Open card $& $` $\'');
  assert.equal(translator.translateText('נמצאו תוצאות לפי „מחק · שמור $&”. · נמצאו 1,000 תוצאות · 5 קבוצות'),
    'Results for “מחק · שמור $&”. · Found 1,000 results · 5 groups');
  assert.equal(translator.translateText('שם ספר · שמור'), 'שם ספר · שמור');
});
