'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const repository = path.resolve(__dirname, '..');
const suites = ['browser.cjs', 'editor-browser.cjs', 'runtime.browser.cjs', 'search.browser.cjs', 'settings.browser.cjs'];
const artifacts = path.resolve(process.env.TEST_ARTIFACT_DIR || path.join(repository, 'artifacts'));
const args = process.argv.slice(2);
const packageIndex = args.indexOf('--package');
const archive = packageIndex >= 0 ? args[packageIndex + 1] : null;
if (packageIndex >= 0 && (!archive || archive.startsWith('--'))) throw new Error('--package requires an archive path');
if (args.some((value, index) => !['--package', '--stress'].includes(value) && !(packageIndex >= 0 && index === packageIndex + 1))) throw new Error('Usage: node scripts/allbrowser.js [--package archive.otzplugin] [--stress]');

let temporary = null;
const report = { kind: 'browser integration with SDK doubles; not live Otzaria', package: archive ? path.basename(archive) : null, suites: [] };
fs.mkdirSync(artifacts, { recursive: true });
try {
  let site = repository;
  if (archive) {
    const absoluteArchive = path.resolve(archive);
    // Verify exact names and source contents before extraction. The runtime
    // allowlist also prevents path traversal and accidental development files.
    const verification = spawnSync(process.env.PYTHON || 'python3', [path.join(repository, 'scripts/package.py'), '--verify', absoluteArchive], { encoding: 'utf8' });
    if (verification.status !== 0) throw new Error(verification.stderr || 'Package verification failed');
    report.packageSha256 = JSON.parse(verification.stdout).sha256;
    temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'book-home-browser-package-'));
    const extraction = spawnSync(process.env.PYTHON || 'python3', ['-c',
      'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', absoluteArchive, temporary], { encoding: 'utf8' });
    if (extraction.status !== 0) throw new Error(extraction.stderr || 'Package extraction failed');
    // Keep the same harnesses alongside the extracted application so legacy
    // __dirname-based harnesses test package files too. These test copies are
    // temporary and are never added to the release archive.
    fs.cpSync(path.join(repository, 'tests'), path.join(temporary, 'tests'), { recursive: true });
    site = temporary;
  }
  const executable = process.env.CHROMIUM_PATH || process.env.CHROMIUM_EXECUTABLE_PATH || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const environment = {
    ...process.env,
    TEST_SITE_ROOT: site,
    TEST_ARTIFACT_DIR: artifacts,
    NODE_PATH: [path.join(repository, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter),
    ...(args.includes('--stress') ? { EDITOR_STRESS: '1' } : {}),
    ...(executable ? { CHROMIUM_PATH: executable, CHROMIUM_EXECUTABLE_PATH: executable, PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: executable } : {})
  };
  for (const suite of suites) {
    const filename = path.join(site, 'tests', suite);
    if (!fs.existsSync(filename)) throw new Error(`Missing browser suite: ${suite}`);
    console.log(`\nRunning ${suite}${archive ? ' against the verified package' : ''}`);
    const result = spawnSync(process.execPath, [filename], { cwd: repository, env: environment, stdio: 'inherit' });
    report.suites.push({ name: suite, passed: result.status === 0, exitCode: result.status, signal: result.signal });
    if (result.error || result.status !== 0) {
      console.error(result.error || new Error(`${suite} failed`));
      process.exitCode = 1;
    }
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  fs.writeFileSync(path.join(artifacts, 'browser-suite.json'), `${JSON.stringify(report, null, 2)}\n`);
  if (temporary) fs.rmSync(temporary, { recursive: true, force: true });
}
