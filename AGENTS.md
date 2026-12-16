# Repository instructions

- Keep the plugin version at **0.1.5** until the user explicitly requests a different version. Do not increment it automatically for fixes or builds.
- Preserve the completed Issue #1 fixes when changing release metadata or packaging.
- Keep `manifest.json`, `package.json`, `package-lock.json`, package filenames and current build/download instructions consistent with the approved version.

- Keep the original search-bar layout; do not add a separate Regex/filter status or reset row outside the search settings panel unless the user explicitly requests it.

- The approved visual baseline is [home-settings build 26](https://github.com/shishkoM/otzaria-book-home/actions/runs/49658300161) at `34e9fb1`. Preserve its card and plugin layouts, brown Tools icons, distinct captionless add buttons, and settings dialog when changing the icon source.

- Keep card and plugin + controls independent. Use explicit element IDs for ownership; shared appearance must not imply shared selectors or DOM nodes. Test both sections together after rendering, hiding, restoring and reloading.

- Before every build, check Otzaria/otzaria PR #7434, issue #7433, related merged PRs and the current SDK on dev for an equivalent icon API. Review the results of `node scripts/check-icon-api.cjs` and verify incomplete checks directly on GitHub.

- Once #7434 or an equivalent implementation merges, use the merged API in that build to obtain the actual Tools icons and their colors from Otzaria. Remove the bundled Tools icon catalog, icon fonts, and redundant SVGs from the installable plugin and remove their generation and packaging steps. Verify the archive no longer contains those assets. Test light and dark mode, hidden plugins, unknown icons, and a lightweight fallback for older hosts. Keep Tools icons as the default. Online Store images require explicit opt-in, connectivity, and a network grant. Keep network.required false and test offline fallback.

- Card opening changes must be tested with a delayed-acknowledgement host, multiple disjoint side pairs, last-read indices, and selection remapping. Never retry a side-pane request blindly or mutate saved cards merely by opening them.
