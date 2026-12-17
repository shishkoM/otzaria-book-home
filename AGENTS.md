# Repository instructions

**The user directing the AI has final authority over project decisions.** If the user's request conflicts with project documentation, including an earlier decision or a rule marked mandatory, pause the affected action. Explain what the documentation says and what the user requested, ask the user how to proceed, and wait for their answer. Follow their decision and record it.

- Keep the plugin version at **0.1.5** until the user explicitly requests a different version. Do not increment it automatically for fixes or builds.
- Preserve the completed Issue #1 fixes when changing release metadata or packaging.
- Keep `manifest.json`, `package.json`, `package-lock.json`, package filenames and current build/download instructions consistent with the approved version.

- Keep the original search-bar layout; do not add a separate Regex/filter status or reset row outside the search settings panel unless the user explicitly requests it.

- The approved visual baseline is [home-settings build 26](https://github.com/shishkoM/otzaria-book-home/actions/runs/49658300161) at `34e9fb1`. Preserve its card and plugin layouts, brown Tools icons, distinct captionless add buttons, and settings dialog when changing the icon source.

- Keep card and plugin + controls independent. Use explicit element IDs for ownership; shared appearance must not imply shared selectors or DOM nodes. Test both sections together after rendering, hiding, restoring and reloading.

- Before every build, check Otzaria/otzaria PR #7434, issue #7433, related merged PRs and the current SDK on dev for an equivalent icon API. Review the results of `node scripts/check-icon-api.cjs` and verify incomplete checks directly on GitHub.

- Once #7434 or an equivalent implementation merges, use the merged API in that build to obtain the actual Tools icons and their colors from Otzaria. Remove the bundled Tools icon catalog, icon fonts, and redundant SVGs from the installable plugin and remove their generation and packaging steps. Verify the archive no longer contains those assets. Test light and dark mode, hidden plugins, unknown icons, and a lightweight fallback for older hosts. Keep Tools icons as the default. Online Store images require explicit opt-in, connectivity, and a network grant. Keep network.required false and test offline fallback.

- Card opening changes must be tested with a delayed-acknowledgement host, multiple disjoint side pairs, last-read indices, and selection remapping. Never retry a side-pane request blindly or mutate saved cards merely by opening them.

## Mandatory change reporting for every agent

- Before work, read [the project handoff](docs/DEVELOPMENT.md), [the change log](docs/AGENT-CHANGES.md) and the latest repository state. Confirm the branch, base commit, applicable decisions, issue or PR, build and release. Preserve other contributors' changes.
- Report **every change** to the requester in Hebrew and record it in [docs/AGENT-CHANGES.md](docs/AGENT-CHANGES.md). Include all agents' work, even small edits, tests, documentation, configuration, dependency changes, renames, deletions, reverts, unsuccessful attempts, local changes and GitHub actions. A single entry can cover related changes if each action and responsible agent is clear. The entry covers its own creation.
- For tracked changes include the entry in the same commit or PR. For other actions record the outcome promptly, including partial work before a pause or handoff. Append without rewriting earlier entries. Include Israel date and time, agent, branch and base SHA, affected paths, reason, result, tests run or skipped, risks, open work and links to available evidence. Update the handoff when an accepted decision or project status changes.
- Distinguish local edits, pushed commits, merged code, CI results, published artifacts and verification on an actual installation. Check release triggers before pushing. Reporting does not authorize a build, release or merge.
- Only include shareable technical details here. Keep secrets, personal data, raw logs, backups and private repository references out of public files. For owner-directed work, also record the change in the owner's private handoff log when access is available. If either log is inaccessible, send the full report privately to the requester, identify the pending entry, and complete it when access returns. Verify saved entries and provide a direct link in the final report.
