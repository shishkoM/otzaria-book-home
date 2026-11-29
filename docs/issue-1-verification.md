# Issue #1 implementation and acceptance record

Source issue: [Y-PLONI's performance review](https://github.com/shishkoM/otzaria-book-home/issues/1). Baseline source: `36b4cd48fafa9cf48dc720062e5d62acf658cb52` (0.1.5). This record tracks the 24 requests independently of the issue's open/closed state.

## Implemented verification infrastructure

- `npm test`: small regression tests using production functions and controlled SDK/DOM doubles; i18n mutation cases use jsdom.
- `npm run measure:selection` and `npm run measure:runtime`: reproducible selection, path-query and polling operation counts against baseline source.
- `npm run test:browser`: four dedicated Chromium suites for translation/diagnostics, editor, runtime and content search, including the 50-cycle explicit-GC retention check. `--package` tests verified extracted release files and `--stress` enables the 200-book/100-rule editor fixture.
- `npm run package` and `npm run verify:package`: explicit 16-file archive, version/CRC/content checks and deterministic metadata.
- `HomeDiagnostics`: opt-in in-memory aggregates without book/query/user content. Detailed scope and measurement limits are in [performance.md](performance.md).
- GitHub Actions runs syntax, regression, operation-count and reproducible-package checks; the dedicated browser job is available through manual dispatch.

## Recorded isolated checks (2026-11-29)

- Eleven i18n/diagnostics/package tests passed under Node 24.22.3, including jsdom mutation behavior. These are small production-code regression tests, not live host measurements.
- The dedicated suite passed in Linux Chromium 152.0.7977.0. All 50 tracked translated subtree roots were collected after 50 create/remove cycles of 100 rows each. Before/after heap snapshots had zero nodes marked detached (`detachedness: 2`); both had 41 attached native nodes. [Recorded browser report](verification/i18n-browser.json).
- JS heap in that instrumented test was 2,043,896 bytes before and 2,222,108 bytes after. This includes the debugger and test driver; it is not evidence of reduced total RAM. The direct lifetime assertion establishes that the removed translated roots were released.
- The small selection comparison recorded 2,200→400 construction attribute writes and 400→2 writes for ArrowDown. [Recorded operation counts](verification/selection-counts.json).
- The runtime comparison recorded 80→10 reader-state calls in two controlled-clock idle minutes, 2→1 pending timers after 100 restarts during a delayed RPC, and 1→0 timers remaining after stop. In the 50,000-book broad-path fixture, warm rows checked fell 50,000→20 and normalizations 150,000→1; the new cold projection separately normalizes 50,000 paths once. [Recorded operation counts](verification/runtime-counts.json).
- The editor Chromium fixture passed with 200 books and 100 rules: no eager TOC requests, no checkbox matrix in the closed panel, stable unaffected rows, preserved rule membership on reorder, and one snapshot/write after a burst of 20 input events.
- Runtime Chromium integration passed early/stable title results and exact identity opening, cancellation, four concurrent image probes, suspend abort/resume and negative catalog caching. The runtime unit suite contains 16 cases, including the external-book-identity regression. Use the combined `npm test` summary for the final total because integration adds further boundary cases.
- Live Otzaria installation, offline use, the minimum host, Windows/WebView2, actual host/WebView process memory, and input/render timing targets require the reference-machine protocol. They were not simulated as passed.

## Task map

| Task | Implementation or decision | Required acceptance evidence |
|---|---|---|
| T01 | Opt-in diagnostics, small source baseline and repeatable host measurement protocol | Operation-count comparison; live reference-machine timing/RAM still separate |
| T02 | Bounded content pages and page cache, explicit next/previous | Search regression tests; host result/order/grouping/return-position matrix |
| T03 | Cached option model; initialize once and change only previous/new selection | `scripts/selection-counts.cjs`; accessibility/navigation tests |
| T04 | Bounded render slices and operation-owned queue/waiters | Fast-stream and cancellation tests; real-frame timing requires host trace |
| T05 | Operation generation/ownership, immediate invalidation and stale-response checks | Pending-await/cancel/resume tests across ordinary/special searches |
| T06 | Weak source/rendered records; coalesced English-only observer; protected snippets/user content | Node/jsdom mutation tests and dedicated browser retention test |
| T07 | Single monitor generation/enable state; coalesced history refresh | Delayed poll restart/stop tests; visible/hidden host idle call count |
| T08 | Terminable local Regex Worker and explicit work budgets | Worker semantics/timeouts/truncation tests; min/current host Worker compatibility |
| T09 | Coalesced draft recovery with lifecycle flush; desired/in-flight/ack dirty state | Input bubbling, delayed ACK, revert-to-baseline, quota/recovery tests |
| T10 | Progressive title/reference/path enrichment with identity preservation | Delayed metadata/tree tests and keyboard Enter identity check |
| T11 | Lazy normalized path cache, TTL and owned in-flight request | Broad-path early exit and stale tree completion tests |
| T12 | Only missing metadata/paths, bounded identity cache and deduplication | Overlapping-query RPC counts and source/type separation |
| T13 | Lazy shared TOC requests and bounded cache | No eager fan-out; dedupe, retry, close and alternate-TOC tests |
| T14 | Stable editor rows and lazy rule controls, correct rule remapping | Row identity, reorder/delete, position/focus and closed-panel DOM tests |
| T15 | Closed advanced panels/counts do not build controls; avoid duplicate input work | Lazy-open/latest-state regression |
| T16 | Bounded save scheduling with explicit card-save semantics | Slow-store convergence, failure, snapshots and dual-storage recovery |
| T17 | Host capability separated from zero hits; bounded explicit fallback | Zero-result, unsupported, transient-error and options compatibility tests |
| T18 | Known-missing image is a cached result; stable URL and TTL | No-image repeated activation/offline refresh tests |
| T19 | Bounded image queue/cache/concurrency; lifecycle pauses | Queue bound, hidden/resume, timeout and fallback tests; WebView2 visual check |
| T20 | Independent boot work progresses concurrently; lazy shared initializers | Delayed permission/navigation/settings tests and first Enter correctness |
| T21 | Shared immutable opening/highlight context and bounded caches | Payload/identity/highlight tests and allocation inspection |
| T22 | No speculative geometry/GPU changes without a remaining measured hotspot | Decision rationale in performance.md; live profile determines any follow-up |
| T23 | Explicit deterministic package; local unminified assets | Repeat archive hash, source/CRC/version match; actual host offline install |
| T24 | Regression suite and this evidence map | Combined suite plus Windows/minimum/current-host acceptance; do not replace with mock-only claims |

The task map describes the implemented paths and the checks that establish them. A live-host acceptance requirement is not automatically satisfied by a Node/jsdom test. Preserve that distinction when updating the final test results.

## Worker/CSP source review

Reviewed Otzaria commit [`f8e84f1b50f47a0f28215d63fd014ddf5e413b5c`](https://github.com/Otzaria/otzaria/commit/f8e84f1b50f47a0f28215d63fd014ddf5e413b5c):

- [plugin_content_security_policy.dart](https://github.com/Otzaria/otzaria/blob/f8e84f1b50f47a0f28215d63fd014ddf5e413b5c/lib/plugins/services/plugin_content_security_policy.dart) includes own origin, plugin asset scheme and local file sources in the fallback `default-src`; no separate restrictive `worker-src` is emitted there.
- [plugin_asset_scheme.dart](https://github.com/Otzaria/otzaria/blob/f8e84f1b50f47a0f28215d63fd014ddf5e413b5c/lib/plugins/services/plugin_asset_scheme.dart) explicitly provides a macOS custom-scheme route for Worker support and serves `.js` as JavaScript with the plugin CSP.
- [plugin_webview_host.dart](https://github.com/Otzaria/otzaria/blob/f8e84f1b50f47a0f28215d63fd014ddf5e413b5c/lib/plugins/view/plugin_webview_host.dart) serves permitted local plugin files with the correct MIME type and CSP, including Worker scripts.
- [plugin_tab_page.dart](https://github.com/Otzaria/otzaria/blob/f8e84f1b50f47a0f28215d63fd014ddf5e413b5c/lib/plugins/view/plugin_tab_page.dart) keeps general file access disabled. Visible Windows plugins use local-file navigation, so a source review alone does not prove the behavior of every installed WebView2 version.

The plugin must surface a clear error when a Worker cannot start; it must never fall back to an uninterruptible regular expression on the UI thread. This source review covers the pinned current host, not a blanket guarantee for the minimum version.
