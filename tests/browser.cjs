/* Dedicated browser verification. Run separately from small deterministic CI tests. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
let playwright;
try { playwright = require('playwright'); }
catch (error) {
  if (!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) throw error;
  playwright = createRequire(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'runtime.cjs'))('playwright');
}

async function main() {
  const report = { platform: process.platform, tests: [], host: 'Chromium with an SDK double; not Otzaria/WebView2' };
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html lang="he"><head><title>test</title></head><body><main id="fixture"></main></body></html>');
    } else if (['/i18n.js', '/diagnostics.js'].includes(pathname)) {
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      res.end(fs.readFileSync(path.join(root, pathname.slice(1))));
    } else { res.statusCode = 404; res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync('/usr/lib/chromium/chromium') ? '/usr/lib/chromium/chromium' : undefined);
  const browser = await playwright.chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--js-flags=--expose-gc'] });
  try {
    report.browser = browser.version();
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(() => {
      const Native = window.MutationObserver;
      window.observerStats = { callbacks: 0, observes: 0, disconnects: 0 };
      window.MutationObserver = class extends Native {
        constructor(callback) {
          // Playwright also installs observers. Count the production i18n
          // observer only, not the test driver's DOM waiting machinery.
          const tracked = String(callback).includes('translateRoots');
          super((...args) => { if (tracked) observerStats.callbacks++; callback(...args); });
          this.tracked = tracked;
        }
        observe(...args) { if (this.tracked) observerStats.observes++; return super.observe(...args); }
        disconnect() { if (this.tracked) observerStats.disconnects++; return super.disconnect(); }
      };
    });
    await page.addScriptTag({ url: '/i18n.js' });
    assert.equal(await page.evaluate(() => observerStats.observes), 0, 'Hebrew does not start an observer');
    await page.evaluate(() => {
      document.getElementById('fixture').innerHTML = `
        <p id="label">שמור</p><p id="dynamic">פותח את „שמור”…</p>
        <section><label title="מחק"><input id="nested-input" placeholder="הקלד שם כרטיס…"></label></section>
        <div class="content-result-snippet">שמור <strong>מחק</strong></div>
        <div class="preview-book-content">מחק</div><div class="content-history-query">שמור</div>
        <div class="hidden-card-choice-name">שמור</div><div class="book-title" title="שמור">שמור</div>
        <div data-i18n-skip><span>מחק</span></div>`;
      HomeI18n.setLanguage('en');
    });
    assert.deepEqual(await page.evaluate(() => ({
      label: document.getElementById('label').textContent,
      nested: document.getElementById('nested-input').placeholder,
      snippet: document.querySelector('.content-result-snippet').textContent,
      preview: document.querySelector('.preview-book-content').textContent,
      history: document.querySelector('.content-history-query').textContent,
      title: document.querySelector('.book-title').title
    })), { label: 'Save', nested: 'Enter card name…', snippet: 'שמור מחק', preview: 'מחק', history: 'שמור', title: 'שמור' });
    report.tests.push('Nested attributes translated; book snippets, preview, queries and names preserved');

    const before = await page.evaluate(() => observerStats.callbacks);
    await page.evaluate(async () => {
      const node = document.getElementById('label').firstChild;
      node.nodeValue = 'סגור';
      document.getElementById('dynamic').title = 'פתח את הכרטיס שם עברי';
      const section = document.createElement('section');
      section.innerHTML = '<div><button title="מחק">מחק</button><input placeholder="הקלד שם כרטיס…"></div>';
      document.getElementById('fixture').append(section);
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    assert.equal(await page.locator('#label').textContent(), 'Close');
    assert.equal(await page.locator('#dynamic').getAttribute('title'), 'Open card שם עברי');
    assert.equal(await page.evaluate(() => observerStats.callbacks - 0) - before, 1, 'own writes do not schedule another observer pass');
    await page.evaluate(async () => {
      document.getElementById('label').firstChild.nodeValue = 'Renderer changed this to English';
      await new Promise(resolve => setTimeout(resolve, 0));
      HomeI18n.setLanguage('he');
    });
    assert.equal(await page.locator('#label').textContent(), 'Renderer changed this to English');
    assert.equal(await page.locator('#dynamic').textContent(), 'פותח את „שמור”…');
    assert.equal(await page.locator('#dynamic').getAttribute('title'), 'פתח את הכרטיס שם עברי');
    assert.equal(await page.locator('#nested-input').getAttribute('placeholder'), 'הקלד שם כרטיס…');
    report.tests.push('Dynamic source replacement, mixed Hebrew messages and language restoration; no self-observation loop');

    const session = await page.context().newCDPSession(page);
    await session.send('HeapProfiler.enable');
    await session.send('Performance.enable');
    const artifacts = path.resolve(process.env.TEST_ARTIFACT_DIR || path.join(root, 'artifacts'));
    fs.mkdirSync(artifacts, { recursive: true });
    async function takeSnapshot(name) {
      if (process.env.HEAP_SNAPSHOTS !== '1') return;
      const output = fs.createWriteStream(path.join(artifacts, name));
      const write = ({ chunk }) => output.write(chunk);
      session.on('HeapProfiler.addHeapSnapshotChunk', write);
      await session.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
      session.off('HeapProfiler.addHeapSnapshotChunk', write);
      await new Promise(resolve => output.end(resolve));
    }
    await page.evaluate(() => { HomeI18n.setLanguage('en'); window.detachedRoots = []; });
    await session.send('HeapProfiler.collectGarbage');
    const baseline = (await session.send('Performance.getMetrics')).metrics.find(x => x.name === 'JSHeapUsedSize').value;
    await takeSnapshot('i18n-before.heapsnapshot');
    for (let cycle = 0; cycle < 50; cycle++) {
      await page.evaluate(async () => {
        const subtree = document.createElement('section');
        for (let i = 0; i < 100; i++) {
          const row = document.createElement('button');
          row.title = 'מחק'; row.textContent = 'שמור'; subtree.append(row);
        }
        document.getElementById('fixture').append(subtree);
        await new Promise(resolve => setTimeout(resolve, 0));
        detachedRoots.push(new WeakRef(subtree));
        subtree.remove();
        await new Promise(resolve => setTimeout(resolve, 0));
      });
    }
    // The last DOM removal can still be pending in Chromium's rendering
    // lifecycle after a zero-delay task. Flush a complete paint cycle before
    // measuring detached roots. The acceptance threshold remains exactly zero.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() =>
      requestAnimationFrame(() => resolve()))));
    await session.send('HeapProfiler.collectGarbage');
    await session.send('HeapProfiler.collectGarbage');
    const after = (await session.send('Performance.getMetrics')).metrics.find(x => x.name === 'JSHeapUsedSize').value;
    const retained = await page.evaluate(() => detachedRoots.filter(ref => ref.deref()).length);
    if (retained) await takeSnapshot('i18n-retained.heapsnapshot');
    assert.equal(retained, 0, 'no removed translated subtree remains strongly reachable');
    report.retention = { cycles: 50, translatedRowsPerCycle: 100, weaklyTrackedRoots: 50, retainedAfterGc: retained, baselineJsHeapBytes: baseline, afterJsHeapBytes: after };
    await takeSnapshot('i18n-after-50-cycles.heapsnapshot');
    report.tests.push('50 English create/remove cycles: all 50 translated subtree roots collected after explicit GC');

    await page.addScriptTag({ url: '/diagnostics.js' });
    const diagnostics = await page.evaluate(async () => {
      const privateValue = 'PRIVATE_QUERY_SHOULD_NEVER_APPEAR';
      let cancelled = 0;
      const originalCall = function (method) {
        if (method === 'search.query') return {
          [Symbol.asyncIterator]() { let i = 0; return {
            async next() { return i++ ? { done: true } : { done: false, value: { results: [{ text: privateValue }] } }; },
            async return() { cancelled++; return { done: true }; }
          }; }
        };
        return Promise.resolve({ text: privateValue });
      };
      window.Otzaria = { call: originalCall };
      const idleBefore = HomeDiagnostics.snapshot();
      HomeDiagnostics.count('disabled.metric');
      HomeDiagnostics.enable();
      await Otzaria.call('library.findBooks', { query: privateValue });
      const iterator = Otzaria.call('search.query', { query: privateValue })[Symbol.asyncIterator]();
      await iterator.next(); await iterator.return();
      sessionStorage.setItem(privateValue, privateValue);
      for (let i = 0; i < 400; i++) HomeDiagnostics.sample('search.render', i / 100);
      HomeDiagnostics.gauge('search.renderQueue', 3);
      const snapshot = HomeDiagnostics.snapshot();
      HomeDiagnostics.disable();
      return { snapshot, idleBefore, restored: Otzaria.call === originalCall, cancelled, privateValue };
    });
    assert.deepEqual(diagnostics.idleBefore.counters, {});
    assert.equal(diagnostics.snapshot.sdk['library.findBooks'].calls, 1);
    assert.equal(diagnostics.snapshot.sdk['search.query'].chunks, 1);
    assert.equal(diagnostics.snapshot.sdk['search.query'].cancellations, 1);
    assert.equal(diagnostics.snapshot.counters['sessionStorage.writes'], 1);
    assert.equal(diagnostics.snapshot.timings['search.render'].recentSamples, 256);
    assert.equal(diagnostics.snapshot.gauges['search.renderQueue'], 3);
    assert.ok(!JSON.stringify(diagnostics.snapshot).includes(diagnostics.privateValue));
    assert.equal(diagnostics.restored, true);
    assert.equal(diagnostics.cancelled, 1);
    report.tests.push('Diagnostics are opt-in, bound samples, preserve iterator cancellation, omit payloads and restore wrappers');
    fs.writeFileSync(path.join(artifacts, 'browser-verification.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exit(1); });
