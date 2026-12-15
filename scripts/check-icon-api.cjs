'use strict';

// Build-time advisory only. No upstream code or data goes into the plugin.
const fs = require('node:fs');
const repo = 'Otzaria/otzaria';
const api = 'https://api.github.com';
const dev = 'https://raw.githubusercontent.com/' + repo + '/dev';
const related = encodeURIComponent('repo:' + repo + ' is:pr is:merged in:title,body 7433');

async function checkIconApi(request = fetch) {
  async function read(url, json = true) {
    const response = await request(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return json ? response.json() : response.text();
  }

  const checks = {
    async pr() {
      const pr = await read(api + '/repos/' + repo + '/pulls/7434');
      if (typeof pr.merged !== 'boolean') throw new Error('Missing PR status');
      return pr.merged ? 'PR #7434 merged' : null;
    },
    async relatedPRs() {
      const result = await read(api + '/search/issues?q=' + related);
      if (result.incomplete_results) throw new Error('Partial PR search');
      const ids = result.items.map(item => item.number).filter(id => Number.isInteger(id) && id !== 7434);
      return ids.length ? 'Merged PRs referencing #7433: #' + ids.join(', #') : null;
    },
    async sdk() {
      const spec = await read(dev + '/docs/plugin-sdk/spec.json');
      const methods = [...spec.apiMethods, ...spec.undocumentedApiMethods];
      if (!methods.includes('plugin.listInstalled')) throw new Error('Unexpected SDK format');
      return methods.some(name => /icon|glyph|^(?:plugin|ui|app)\..*(?:image|asset|svg)/i.test(name))
        ? 'Icon-related SDK method found on dev' : null;
    },
    async installed() {
      const bridge = await read(dev + '/lib/plugins/bridge/plugin_bridge_adapter.dart', false);
      // The fonts bridge has a distinct listInstalled case in the same file.
      const cases = bridge.matchAll(/case ['"]listInstalled['"]:([\s\S]*?)(?=\n\s*(?:case |default:))/g);
      const body = Array.from(cases, match => match[1]).find(text => /['"]pluginId['"]\s*:/.test(text));
      if (!body) throw new Error('Could not locate plugin.listInstalled');
      const keys = Array.from(body.matchAll(/['"](\w+)['"]\s*:/g), match => match[1]);
      return !keys.includes('toolTabIconName') || keys.some(key =>
        key !== 'toolTabIconName' && /icon|glyph|image|svg|png/i.test(key))
        ? 'plugin.listInstalled icon fields changed on dev' : null;
    }
  };

  const entries = Object.entries(checks);
  const results = await Promise.allSettled(entries.map(([, check]) => check()));
  const found = results.map(r => r.value).filter(Boolean);
  const unavailable = results.flatMap((r, i) => r.status === 'rejected' ? [entries[i][0]] : []);
  return { found, unavailable };
}

if (require.main === module) {
  checkIconApi().then(({ found, unavailable }) => {
    const lines = [];
    if (found.length) lines.push(...found, 'Review the merged API and update the icon renderer before distribution.');
    if (unavailable.length) lines.push('Incomplete upstream check: ' + unavailable.join(', ') + '. Verify manually.');
    if (!lines.length) lines.push('No merge of #7434 or equivalent icon API detected on dev.');
    const message = lines.join(' ');
    console.log((process.env.GITHUB_ACTIONS && (found.length || unavailable.length) ? '::warning::' : '') + message);
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        '### Otzaria icon API · [PR #7434](https://github.com/Otzaria/otzaria/pull/7434)\n\n' + message + '\n');
    }
  });
}

module.exports = { checkIconApi };
