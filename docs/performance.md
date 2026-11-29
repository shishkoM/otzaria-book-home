# Performance measurement and regression protocol

This document separates deterministic regression evidence from measurements in a live Otzaria WebView. Operation counts are not CPU time, JS heap is not total application memory, and a passing mock-SDK test does not establish compatibility with every host version.

The maintained plugin version is **0.1.5**, with all fixes retained, until the user authorizes a change. The original baseline and the updated package have the same version string: identify comparisons by source commit and package SHA-256. The full regression and Chromium results below were recorded before this metadata-only version correction; the previous 0.1.6 validation artifact is superseded, and its browser results have not been relabeled as a new 0.1.5 run. The corrected 0.1.5 package was rebuilt and source-verified separately. Exact package provenance and the GitHub build/download workflow are in [issue-1-verification.md](issue-1-verification.md).

## Reproducible selection baseline

Baseline: [`36b4cd48fafa9cf48dc720062e5d62acf658cb52`](https://github.com/shishkoM/otzaria-book-home/commit/36b4cd48fafa9cf48dc720062e5d62acf658cb52), version 0.1.5. `tests/fixtures/selection-before.js` preserves its selection functions. The comparison evaluates these functions and the current production functions against the same small DOM fixture.

```sh
npm ci --ignore-scripts
npm run measure:selection
```

For 200 options appended in batches of 20, the revised selection implementation produced the following counts in the development environment:

| Operation | 0.1.5 baseline | Revised implementation |
|---|---:|---:|
| Attribute writes to options while building the list | 2,200 | 400 |
| Options returned by full-list queries while building | 1,100 | 20 |
| Attribute writes to options for one ArrowDown | 400 | 2 |
| Options returned by full-list queries for one ArrowDown | 400 | 0 |

The new implementation also examines each newly inserted option once; that incremental work is separate from the full-list-query column. These counts show removal of repeated list-wide work, without asserting a measured latency or RAM improvement.

## Reproducible library and polling baseline

```sh
npm run measure:runtime
```

This comparison loads the actual source functions from the baseline commit and the working tree, with synthetic libraries and a controlled clock. The Git checkout must include the baseline commit; CI uses a full-history checkout. [Recorded counts](verification/runtime-counts.json):

| Scenario | 0.1.5 baseline | Revised implementation |
|---|---:|---:|
| Warm broad path query, 1,000 books: rows checked | 1,000 | 20 |
| Warm broad path query, 10,000 books: rows checked | 10,000 | 20 |
| Warm broad path query, 50,000 books: rows checked | 50,000 | 20 |
| Warm broad path query, 50,000 books: query/path normalizations | 150,000 | 1 |
| Reader-state calls in two simulated visible idle minutes | 80 | 10 |
| Reader-state calls in two simulated hidden idle minutes | 0 | 0 |
| Pending timers after 100 restarts during one delayed RPC | 2 | 1 |
| Pending timers after stopping that monitor | 1 | 0 |

The new path projection normalizes each stored path once on a cold cache build (1,000/10,000/50,000 normalizations respectively); subsequent queries normalize their query once and stop after finding the 20 requested matches. All these broad-query fixtures return the same 20 results. A selective query may legitimately examine more rows. Polling counts describe a synthetic idle reader with immediate RPC replies and no activity events; they are not a two-minute measurement inside Otzaria.

## Opt-in diagnostics

`diagnostics.js` is dormant by default. In an Otzaria development console:

```js
HomeDiagnostics.enable();
// Perform the scenario, then inspect/export the aggregate object:
HomeDiagnostics.snapshot();
HomeDiagnostics.disable();
```

To instrument from initial document load, set `window.BOOK_HOME_DIAGNOSTICS = true` before loading `diagnostics.js` in a development copy. Do not ship that opt-in in a release. `HomeDiagnostics.attachSdk()` reattaches instrumentation if a development host replaces the SDK object.

Snapshots contain aggregate SDK calls, UTF-8 request/response byte lengths, stream chunk/cancellation counts, storage write counts/bytes, resource timing totals, DOM counts, explicitly supplied cache/queue gauges and bounded timing samples. They contain no query text, book text, user names, URLs, storage keys/values or exception messages. Wrappers preserve the SDK result and iterator cancellation behavior, and are removed by `disable()`. Diagnostic overhead includes serialization to count bytes; use the same instrumentation setting on both compared versions and separately measure an uninstrumented trace.

Each timing metric retains at most 256 recent durations. `p50Ms` and `p95Ms` describe that recent window; `meanMs`, `count` and `maxMs` cover the current run. At most 80 named metrics plus an `other` bucket are retained per metric group. Resource Timing byte totals can be zero for cached/cross-origin resources and exclude host-side network requests. Event Timing observes events of at least 16 ms; its distribution is **not** the distribution of every input handler. Use explicit handler samples or a browser performance trace to evaluate the input p95 target. `performance.memory` is available only in some engines and is not process RSS.

## Budgets and behavior

| Work | Bound or policy |
|---|---|
| Content result DOM | A genuine page, at most 200 rows; next/previous navigation is explicit |
| Page cache | At most 3 pages with a 5-minute TTL; evicted pages can be requested again |
| Render slice | At most 12 rows or a 6 ms elapsed budget before yielding |
| Search stream consumption | Consume a bounded SDK page promptly; never await rendering between every `next()` |
| Regex fallback | Local terminable Worker; bounded books, UTF-16 text, candidates, results and elapsed time; incomplete work is reported |
| Translation | Weak node keys; only changed strings retained; observer connected only in English and disconnected during its own writes |
| Diagnostic timing samples | 256 samples per metric; diagnostics disabled by default |

For selected-book Regex, an incomplete over-budget book is skipped and reported as partial; a cut prefix is never treated as a complete book, preserving end-of-book and lookaround semantics. The indexed-candidate route explicitly reports candidate-snippet semantics and partial coverage. Native Regex is not selected automatically until its syntax, flags and positions are verified against the JavaScript contract.

Local Worker availability depends on the installed host and WebView. A Worker startup failure ends the Regex operation with an explanatory message; it never runs the expression on the UI thread as a fallback. The pinned current-host CSP/source review is recorded in [issue-1-verification.md](issue-1-verification.md), and does not replace minimum-version or Windows/WebView2 testing.

The full-book Regex route is used only for an exclusively selected-book scope. Additional scope types are combined with AND by the host and must not be silently ignored. Other scopes use bounded indexed candidates or a clear unsupported-scope message. Full-book budgets are eight books, 1 Mi UTF-16 code units per book, 2 Mi total, 500 results, 750 ms per Worker computation and a 20-second operation deadline. Indexed candidates are limited to 2,000. An ordinary host RPC already in flight may continue after the UI operation is cancelled; stale continuations cannot update the UI or start more work.

Native any-order and extended native-search-tab settings are version-dependent (documented from Otzaria 0.9.98.1; the plugin minimum remains 0.9.98). A valid native zero-result response and a transient failure never trigger permutation fallback. Explicit unsupported capability can use at most 24 permutations of four words and 500 combined results, with partial coverage disclosed. Unsupported multi-word negative-query semantics are reported explicitly. Native-tab handoff sends only fields accepted by that API, rejects combinations it cannot preserve, and opens Regex with `autoSearch: false` for review of the host's syntax and case behavior.

Draft recovery coalesces input for 250 ms with a 1,000 ms maximum wait and flushes on explicit editor actions and lifecycle exits. A sudden process termination can therefore lose the most recent unflushed edits; it is not a synchronous per-keystroke guarantee. Recovery holds at most 20 drafts/2 MiB and surfaces quota failures. Explicit card saves have one active and one distinct pending snapshot; a third distinct request receives a retryable busy error instead of being silently discarded or falsely acknowledged.

The slice budget cannot preempt one expensive DOM operation and is a scheduling target, not a claim that every frame finishes within 6 ms. Calibrate result limits and Regex budgets from actual host traces. See the constants beside the production implementations for exact search/editor/cache bounds.

## Dedicated browser test

```sh
npx playwright install chromium
HEAP_SNAPSHOTS=1 npm run test:browser
npm run package
HEAP_SNAPSHOTS=1 npm run test:browser -- --package book-home-0.1.5.otzplugin --stress
```

`tests/browser.cjs` checks nested attributes, protected book/user text, dynamic language restoration, absence of translation self-loops, and 50 English create/remove cycles with 100 translated rows per cycle. It uses `WeakRef` and explicit test-only GC to check that removed translated subtree roots become unreachable. It records JS heap measurements and optional snapshots. A separate diagnostics check verifies cancellation semantics and absence of private payloads in snapshots. The generated report is `artifacts/browser-verification.json`.

`scripts/allbrowser.js` runs that suite together with editor, runtime and content-search browser harnesses. It normalizes `CHROMIUM_PATH` for each harness. With `--package`, it first verifies the archive against the current source, extracts it into a temporary directory, and runs the harnesses against the extracted runtime files; temporary copies of the tests are not included in the release. `--stress` enables the editor fixture with 200 books and 100 rules. `TEST_SITE_ROOT` is passed to the harnesses and `TEST_ARTIFACT_DIR` selects the output folder. Aggregate status is written to `artifacts/browser-suite.json` even if a suite fails. Run only translation/diagnostics with `npm run test:browser:i18n`.

The editor browser fixture has verified zero TOC requests and zero rule checkboxes on opening the 200-book/100-rule card, controls for only the expanded rule, stable unaffected row identity, rule membership after reorder, one recovery snapshot/write for a burst of 20 input events, lazy regular/alternate TOCs and cleanup on close. The runtime browser fixture has verified early stable title results, cancellation and exact opening, plus four concurrent icon probes, suspend abort/resume and negative icon-cache TTL behavior.

These dedicated tests use Chromium and SDK doubles. Run them after relevant lifecycle/search/editor changes or before a release; the default CI suite uses small deterministic regression tests. Never infer host-process or decoded-image memory from the JS heap report.

## Live Otzaria comparison

For each run record: source commit and package SHA-256, Otzaria version, WebView version, OS, CPU/RAM, library size/index state, display scale and language. Compare the minimum supported host (0.9.98) with the current host. Use the built `.otzplugin`, verify the install is the expected version, and keep the same data and index state between before/after runs.

1. Separate cold start, warm start, cold search index and warm search index. Record time until the field accepts input, first result, first useful result, and completed user-requested page.
2. After warm-up, repeat short actions at least 20 times. Record sample count and distribution for expensive actions. Collect input/render p50/p95, long tasks, SDK bytes/calls, storage writes, DOM size, queue/cache peaks, network requests and both host/WebView process memory.
3. Run two minutes visible and two minutes hidden/suspended. Confirm at most one history poll and future timer, no new speculative work while hidden, and correct resume behavior.
4. Exercise 0/100/1,000/10,000 results with fast small/large chunks, next/previous pages, mixed snippet heights, grouping/counts, clear/new query and cancellation during pending SDK work. Open a result and return to the same page and selection.
5. Exercise rapid title/scope input with delayed metadata/tree responses, duplicate titles, personal books and exact references. A selected row must retain its identity while enrichment arrives.
6. Exercise editor cards up to 200 books, 50 positions per book, 100 rules and 20 drafts. Closed panels must remain small. Verify reorder/delete remapping, TOC deduplication, dirty ACK races, delayed storage, quota errors, both-storage failure, one-storage recovery and future-schema protection.
7. Exercise any-order zero results, explicit unsupported capability, transient failures and permutations; Regex Unicode/zero-length/end-of-book/multiline cases, costly patterns, cancellation and every truncation boundary.
8. Run 30–50 search/editor create/remove cycles in English, collect GC snapshots for testing, and distinguish expected bounded caches from detached DOM retention. Repeat with image loads/offline/revocation and inspect WebView2's previous icon-after-hover problem.

Provisional targets from the issue: input-handler p95 below 16 ms, no repeated tasks over 50 ms in normal paths, and stable repeated-cycle memory after cache warm-up. Set an absolute RAM target only after measuring the reference machine. Record any host latency separately from work added by the plugin.

## Geometry and code splitting decision

No blanket `will-change`, GPU layering, speculative geometry cache or broad code split is justified by the current evidence. The dominant verified problems are excess work and retention. Geometry invalidation must cover language, direction, font size, resize, content and panel state; an incomplete cache can move keyboard focus incorrectly. Revisit layout/paint only when a live trace identifies a remaining hotspot. Unminified source remains in the package; the deterministic archive reduces release ambiguity without pretending that fewer downloaded bytes imply lower runtime memory.
