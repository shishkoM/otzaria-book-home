# Repository instructions

- Keep the plugin version at **0.1.5** until the user explicitly requests a different version. Do not increment it automatically for fixes or builds.
- Preserve the completed Issue #1 fixes when changing release metadata or packaging.
- Keep `manifest.json`, `package.json`, `package-lock.json`, package filenames and current build/download instructions consistent with the approved version.

- Keep the original search-bar layout; do not add a separate Regex/filter status or reset row outside the search settings panel unless the user explicitly requests it.

- Keep card and plugin + controls independent. Use explicit element IDs for ownership; shared appearance must not imply shared selectors or DOM nodes. Test both sections together after rendering, hiding, restoring and reloading.

- Card opening changes must be tested with a delayed-acknowledgement host, multiple disjoint side pairs, last-read indices, and selection remapping. Never retry a side-pane request blindly or mutate saved cards merely by opening them.
