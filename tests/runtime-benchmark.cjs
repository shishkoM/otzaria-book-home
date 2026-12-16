'use strict';
// Reproducible operation counts, not CPU/RAM/latency measurements.
// Run from a Git checkout: node tests/runtime-benchmark.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const repository = path.join(__dirname, '..');
const baselineCommit = '36b4cd48fafa9cf48dc720062e5d62acf658cb52';
const baseline = execFileSync('git', ['show', `${baselineCommit}:script.js`], { cwd: repository, encoding: 'utf8' });
const current = fs.readFileSync(path.join(repository, 'script.js'), 'utf8');
function extract(source, name) {
  const match = new RegExp(`^  (?:async )?function ${name}\\(`, 'm').exec(source);
  if (!match) throw new Error(`Missing source function: ${name}`);
  return source.slice(match.index, source.indexOf('\n  }', match.index) + 4);
}
function env(source, names, values = {}) {
  const sandbox = { Map, Set, Promise, Number, String, Array, Object, JSON,
    console: { warn() {}, debug() {} },
    setTimeout: (callback) => queueMicrotask(callback),
    runtimeBackgroundActive: () => true,
    numericBookId: (id) => Number.isInteger(id) ? id : null,
    SEARCH_LIMIT: 10,
    LIBRARY_PATH_MAX_BOOKS: 100000,
    LIBRARY_PATH_MAX_CHARACTERS: 16 * 1024 * 1024,
    ...values
  };
  vm.createContext(sandbox);
  vm.runInContext(names.map((name) => extract(source, name)).join('\n'), sandbox);
  return sandbox;
}
async function pathOperations(size) {
  const raw = Array.from({ length: size }, (_, id) => ({ id, title: `Book ${id}`, type: 'text', categoryPath: 'folder' }));
  const common = ['normalizeSearchText', 'finderBookFolderKey', 'treeBookKey', 'flattenLibraryTree', 'findPathBooks'];
  const old = env(baseline, [...common, 'libraryPathMatchesQuery'], {
    getLibraryTreeBooks: async () => raw,
    enrichBookMetadata: async (book) => book
  });
  let oldNormalized = 0, oldChecks = 0;
  const oldNormalize = old.normalizeSearchText, oldMatch = old.libraryPathMatchesQuery;
  old.normalizeSearchText = (value) => { oldNormalized++; return oldNormalize(value); };
  old.libraryPathMatchesQuery = (...args) => { oldChecks++; return oldMatch(...args); };
  const before = await old.findPathBooks('folder', []);

  const after = env(current, common);
  let normalizations = 0, identities = 0;
  const normalize = after.normalizeSearchText, key = after.treeBookKey;
  after.normalizeSearchText = (value) => { normalizations++; return normalize(value); };
  after.treeBookKey = (book) => { identities++; return key(book); };
  const categories = Array.from({length:size/100},(_,n)=>({
    title:'folder '+n+' end',
    books:raw.slice(n*100,n*100+100).map((b,i)=>({...b,categoryPath:undefined}))
  }));
  const memory = process.memoryUsage().heapUsed;
  const start = performance.now();
  const projection = await after.flattenLibraryTree({categories});
  const coldMs = performance.now() - start;
  const memoryDeltaBytes = process.memoryUsage().heapUsed - memory;
  const coldNormalizations = normalizations;
  after.getLibraryTreeBooks = async () => projection;
  const probes=[];
  for(const index of [0, Math.floor(size/200), size/100-1, -1, -2]) {
    const query = 'folder '+(index===-2?0:index)+' end';
    normalizations=identities=0;
    const stats = {comparisons:0};
    const begin=performance.now();
    const out=await after.findPathBooks(query,index===-2?raw.slice(3,100):[],()=>true,stats);
    if (stats.comparisons > size/100) throw Error('Compared more paths than folders');
    const warmMs=performance.now()-begin;
    const expected=raw.slice(index<0?0:index*100,index===-1?0:index===-2?3:index*100+20);
    if(out.map(b=>b.id).join()!==expected.map(b=>b.id).join()) throw Error('Path order changed');
    probes.push({query,comparisons:stats.comparisons,identities,normalizations,warmMs,returned:out.length});
  }
  return {
    books: size,
    baseline: { pathRowsChecked: oldChecks, queryAndPathNormalizations: oldNormalized, returned: before.length },
    current: { coldProjectionPathNormalizations: coldNormalizations, coldMs, memoryDeltaBytes, probes }
  };
}
async function settle() { for (let i = 0; i < 16; i++) await Promise.resolve(); }
function simulatedClock() {
  let now = 0, serial = 0;
  const timers = new Map();
  return {
    timers,
    setTimeout(callback, delay) { const id = ++serial; timers.set(id, { callback, due: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    async advanceTo(until) {
      for (;;) {
        const next = [...timers].sort((a, b) => a[1].due - b[1].due)[0];
        if (!next || next[1].due > until) { now = until; break; }
        now = next[1].due; timers.delete(next[0]); next[1].callback(); await settle();
      }
    }
  };
}
function monitorEnv(source, clock, call) {
  const names = ['currentOpenTabsSignature', 'stopClosedBooksMonitor', 'monitorClosedBooks', 'startClosedBooksMonitor'];
  if (source.includes('  function scheduleClosedBooksMonitor(')) names.push('runtimeBackgroundActive', 'scheduleClosedBooksMonitor', 'readCurrentReaderState');
  return env(source, names, {
    ...clock,
    window: { Otzaria: { call } },
    document: { visibilityState: 'visible' }, pluginSuspended: false, runtimePaused: false,
    runtimeGeneration: 0, readerStateRequestGeneration: -1, readerStatePromise: null,
    openTabsSignature: null, closedBooksMonitorTimer: null,
    closedBooksMonitorEnabled: false, closedBooksMonitorRunning: false,
    closedBooksMonitorDelay: 1500, closedBooksMonitorGeneration: 0,
    readerTabs: (state) => state.openTabs, historyIdentity: (book) => book.id,
    unwrapHostResponse: (response) => response, loadClosedHistory: async () => {}
  });
}
async function monitorOperations(source) {
  let calls = 0;
  const clock = simulatedClock();
  const h = monitorEnv(source, clock, async () => { calls++; return { openTabs: [] }; });
  h.startClosedBooksMonitor();
  await clock.advanceTo(120000);
  const visible = calls;
  h.document.visibilityState = 'hidden'; h.stopClosedBooksMonitor();
  await clock.advanceTo(240000);
  return { visibleTwoMinutesReaderCalls: visible, hiddenTwoMinutesReaderCalls: calls - visible };
}
async function restartOperations(source) {
  let complete;
  const pending = new Promise((resolve) => { complete = resolve; });
  const clock = simulatedClock();
  const h = monitorEnv(source, clock, () => pending);
  h.startClosedBooksMonitor(); await clock.advanceTo(250);
  for (let i = 0; i < 100; i++) h.startClosedBooksMonitor();
  complete({ openTabs: [] }); await settle();
  const afterRestarts = clock.timers.size;
  h.stopClosedBooksMonitor();
  return { timersAfter100RestartsDuringRpc: afterRestarts, timersAfterStop: clock.timers.size };
}
(async () => {
  const paths = [];
  for (const size of [1000, 10000, 50000]) paths.push(await pathOperations(size));
  console.log(JSON.stringify({
    baselineCommit,
    evidence: 'Synthetic Node library, timing and heap deltas are samples, not Windows measurements.',
    paths,
    monitor: { baseline: await monitorOperations(baseline), current: await monitorOperations(current) },
    monitorRestart: { baseline: await restartOperations(baseline), current: await restartOperations(current) }
  }, null, 2));
})().catch((error) => { console.error(error); process.exitCode = 1; });
