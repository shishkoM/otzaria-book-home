'use strict';

// Build-time advisory only. No upstream code or data goes into the plugin.
const fs = require('node:fs');
const repo = 'Otzaria/otzaria';
const api = 'https://api.github.com';
const path = require('node:path');
const related = encodeURIComponent('repo:' + repo + ' is:pr is:merged in:title,body 7433');

async function checkIconApi(request = fetch, evidence = {}) {
  async function read(url, json = true) {
    const headers = {};
    if (process.env.ICON_TOKEN && new URL(url).origin === api) headers.Authorization = 'Bearer ' + process.env.ICON_TOKEN;
    const response = await request(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return json ? response.json() : response.text();
  }

  const apiRoot = api + '/repos/' + repo;
  const revision = read(apiRoot + '/commits/dev').then(commit => {
    if (!/^[a-f0-9]{40}$/.test(commit.sha)) throw new Error('No dev revision');
    evidence.sha = commit.sha;
    return 'https://raw.githubusercontent.com/' + repo + '/' + commit.sha;
  });
  const checks = {
    async issue() {
      const issue = await read(apiRoot + '/issues/7433');
      if (!['open','closed'].includes(issue.state)) throw new Error('Missing issue status');
      evidence.issue7433 = issue.state;
    },
    async pr() {
      const pr = await read(api + '/repos/' + repo + '/pulls/7434');
      if (typeof pr.merged !== 'boolean') throw new Error('Missing PR status');
      evidence.merged7434 = pr.merged;
      return pr.merged ? 'PR #7434 merged' : null;
    },
    async relatedPRs() {
      const result = await read(api + '/search/issues?q=' + related);
      if (result.incomplete_results) throw new Error('Partial PR search');
      const ids = result.items.map(item => item.number).filter(id => Number.isInteger(id) && id !== 7434);
      evidence.relatedMerged = ids;
      return ids.length ? 'Merged PRs referencing #7433: #' + ids.join(', #') : null;
    },
    async sdk() {
      const spec = await read(await revision + '/docs/plugin-sdk/spec.json');
      const methods = [...spec.apiMethods, ...spec.undocumentedApiMethods];
      if (!methods.includes('plugin.listInstalled')) throw new Error('Unexpected SDK format');
      const iconMethods = methods.filter(name => /icon|glyph|^(?:plugin|ui|app)\..*(?:image|asset|svg)/i.test(name));
      evidence.iconMethods = iconMethods;
      evidence.resolverAvailable = methods.includes('icons.resolve') &&
        spec.methodPermissions?.['icons.resolve'] === 'app.info.read' &&
        spec.baselinePermissions?.includes('app.info.read') === true;
      return iconMethods.length ? 'Icon-related SDK methods on dev: ' + iconMethods.join(', ') : null;
    },
    async installed() {
      const bridge = await read(await revision + '/lib/plugins/bridge/plugin_bridge_adapter.dart', false);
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
  evidence.failures = Object.fromEntries(results.flatMap((r,i) => r.status === 'rejected'
    ? [[entries[i][0], String(r.reason?.message || 'unavailable')]] : []));
  // #7434 and its name-to-PNG method are now the expected SDK contract.
  // Still surface new methods, field changes and missing baseline access.
  evidence.expectedResolver = evidence.merged7434 === true && evidence.resolverAvailable === true &&
    evidence.iconMethods.length === 1 && found.length === 2 && !unavailable.length;
  return { found, unavailable };
}

if (require.main === module) {
  const evidence = {};
  checkIconApi(fetch, evidence).then(({ found, unavailable }) => {
    if (process.env.ICON_REPORT) {
      fs.mkdirSync(path.dirname(process.env.ICON_REPORT), { recursive:true });
      fs.writeFileSync(process.env.ICON_REPORT, JSON.stringify({ ...evidence, found, unavailable }, null, 2) + '\n');
    }
    const lines = [];
    if (evidence.expectedResolver) lines.push('Confirmed #7434: icons.resolve with baseline access and toolTabIconName.');
    else if (found.length) lines.push(...found, 'Review changes to the upstream icon contract before distribution.');
    if (unavailable.length) lines.push('Incomplete upstream check: ' + unavailable.join(', ') + '. Verify manually.');
    if (!lines.length) lines.push('No merge of #7434 or equivalent icon API detected on dev.');
    const message = lines.join(' ') + ' Revision: ' + (evidence.sha || 'unavailable') +
      ' | #7433: ' + (evidence.issue7433 || 'unavailable') + ' | #7434 merged: ' + (evidence.merged7434 ?? 'unknown');
    console.log((process.env.GITHUB_ACTIONS && !evidence.expectedResolver && (found.length || unavailable.length) ? '::warning::' : '') + message);
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        '### Otzaria icon API · [PR #7434](https://github.com/Otzaria/otzaria/pull/7434)\n\n' + message + '\n');
    }
  });
}

module.exports = { checkIconApi };
