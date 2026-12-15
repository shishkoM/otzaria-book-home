# Repository instructions

- Keep the plugin version at **0.1.5** until the user explicitly requests a different version. Do not increment it automatically for fixes or builds.
- Preserve the completed Issue #1 fixes when changing release metadata or packaging.
- Keep `manifest.json`, `package.json`, `package-lock.json`, package filenames and current build/download instructions consistent with the approved version.

- Keep the original search-bar layout; do not add a separate Regex/filter status or reset row outside the search settings panel unless the user explicitly requests it.

- Keep card and plugin + controls independent. Use explicit element IDs for ownership; shared appearance must not imply shared selectors or DOM nodes. Test both sections together after rendering, hiding, restoring and reloading.

- Before every build, check Otzaria/otzaria PR #7434, issue #7433, related merged PRs and the current SDK on dev for an equivalent icon API. Review the results of `node scripts/check-icon-api.cjs` and verify incomplete checks directly on GitHub. If an implementation has merged, read the merged API contract and use it for Tools icons in that build. Preserve the brown styling and test supported and older hosts, hidden plugins and unknown icons. Keep Tools icons as the default. Online Store images require explicit opt-in, connectivity, and a network grant. Keep network.required false and test offline fallback.

- Card opening changes must be tested with a delayed-acknowledgement host, multiple disjoint side pairs, last-read indices, and selection remapping. Never retry a side-pane request blindly or mutate saved cards merely by opening them.
