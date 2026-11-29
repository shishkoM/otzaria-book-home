# Issue #1 implementation and acceptance record

Source issue: [Y-PLONI's performance review](https://github.com/shishkoM/otzaria-book-home/issues/1). Baseline source: `36b4cd48fafa9cf48dc720062e5d62acf658cb52` (0.1.5). This record tracks the 24 requests independently of the issue's open/closed state.

## Implemented verification infrastructure

- `npm test`: small regression tests using production functions and controlled SDK/DOM doubles; i18n mutation cases use jsdom.
- `npm run measure:selection` and `npm run measure:runtime`: reproducible selection, path-query and polling operation counts against baseline source.
- `npm run test:browser`: four dedicated Chromium suites for translation/diagnostics, editor, runtime and content search, including the 50-cycle explicit-GC retention check. `--package` tests verified extracted release files and `--stress` enables the 200-book/100-rule editor fixture.
- `npm run package` and `npm run verify:package`: explicit 16-file archive, version/CRC/content checks and deterministic metadata.
- `HomeDiagnostics`: opt-in in-memory aggregates without book/query/user content. Detailed scope and measurement limits are in [performance.md](performance.md).
- GitHub Actions runs syntax, regression, operation-count and reproducible-package checks; the dedicated browser job is available through manual dispatch.

## Current package: version 0.1.5 (2026-11-29)

The maintained version is **0.1.5**, with all Issue #1 fixes retained. It must remain 0.1.5 until the user explicitly authorizes a version change. The original baseline and the updated package therefore share a version string; source commits and package checksums distinguish them.

The corrected `book-home-0.1.5.otzplugin` was rebuilt locally, verified against the source, and passed the packaging regression check. It contains 16 runtime files and is 147,587 bytes. Its local SHA-256 is `9756b633a64ad23a9f5391c9d4906f796f6340ebd11148293874c82f1fcae431`. A direct archive comparison confirmed the same 16 entries and byte-identical contents for all 15 non-manifest files. The manifest JSON differs only in `version`; `minAppVersion` and all fixes remain unchanged. [Current build record](verification/current-build.json).

The [GitHub build workflow](https://github.com/shishkoM/otzaria-book-home/actions/workflows/verify.yml) builds and verifies the maintained version and publishes the **book-home-0.1.5** download artifact containing `book-home-0.1.5.otzplugin` and `book-home-0.1.5.sha256`. Successful main-branch builds also publish those exact files as directly downloadable [Release assets](https://github.com/shishkoM/otzaria-book-home/releases), after verifying the downloaded artifact against its checksum and source. Each release points to the run's exact source commit and has a unique build tag; the plugin version remains 0.1.5. The direct plugin file contains `manifest.json` at the archive root. The outer Actions artifact ZIP and GitHub source-code archives are not installation packages. GitHub records each run's completion status and download; use the checksum accompanying the selected build.

## Retained runtime validation before the version correction

The following checks were recorded on 2026-11-29 before the user corrected the version. They used the now-superseded **0.1.6 validation artifact**, built from runtime source at commit [`8e67940`](https://github.com/shishkoM/otzaria-book-home/commit/8e67940071819445b1f958f252daff01b785b4d1). That historical archive had SHA-256 `b3b0131b6688e0eb87fbbac2393044df08126e53959a0642e66dbd814d1c21e9`, contained 16 files, and was 147,587 bytes. Its source match and byte-identical repeat build were verified in the same Python/zlib environment. [Prior validation record](verification/prior-validation.json).

These results remain evidence for the unchanged runtime code. **They are not relabeled as a fresh Chromium run against the corrected 0.1.5 package.** The metadata-only correction did not trigger another browser run.

- All **78 regression tests passed** under Node 24.22.3, with no failed, cancelled or skipped tests. These exercise production code with controlled SDK/DOM doubles, including jsdom mutation behavior; they are not live host measurements.
- All **four browser suites passed on files extracted from that exact historical archive**, using Linux Chromium 152.0.7977.0 and SDK doubles. The aggregate report records the archive hash. [Historical packaged-suite results](verification/package-browser.json).
- All 50 tracked translated subtree roots were collected after 50 create/remove cycles of 100 rows each. [Recorded browser report](verification/i18n-browser.json).
- JS heap in that instrumented test was 2,047,540 bytes before and 2,225,752 bytes after. This includes the debugger and test driver; it is not evidence of reduced total RAM. The direct lifetime assertion establishes that the removed translated roots were released.
- The small selection comparison recorded 2,200→400 construction attribute writes and 400→2 writes for ArrowDown. [Recorded operation counts](verification/selection-counts.json).
- The runtime comparison recorded 80→10 reader-state calls in two controlled-clock idle minutes, 2→1 pending timers after 100 restarts during a delayed RPC, and 1→0 timers remaining after stop. In the 50,000-book broad-path fixture, warm rows checked fell 50,000→20 and normalizations 150,000→1; the new cold projection separately normalizes 50,000 paths once. [Recorded operation counts](verification/runtime-counts.json).
- The editor Chromium fixture passed with 200 books and 100 rules: no eager TOC requests, no checkbox matrix in the closed panel, stable unaffected rows, preserved rule membership on reorder, and one snapshot/write after a burst of 20 input events.
- Runtime Chromium integration passed early/stable title results and exact identity opening, cancellation, four concurrent image probes, suspend abort/resume and negative catalog caching. The 21 runtime regression cases also cover external-book identity, initialization ownership during suspension and catalog retry cooldowns.
- Search Chromium integration passed 11 scenarios: demand-driven pages for a 10,000-hit fixture, bounded live rows, cache eviction/back navigation, keyboard selection, reader return, cancellation during a pending stream, native handoff, the actual local Regex Worker, matches across retrieval chunks, line/opening identity and termination of a pathological Regex while the UI remained responsive. [Search browser report](verification/search-browser.json).
- Syntax checks and the two operation-count comparisons passed. No timing/RAM improvement is inferred from synthetic SDK latency or operation counts.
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
