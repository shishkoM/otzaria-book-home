const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

test('package is deterministic, complete, source-identical and excludes development files', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'book-home-package-'));
  try {
    // Run the real packager in isolation. Dummy bytes avoid a dependency on the
    // parent working tree while parallel implementation is still in progress.
    const code = `
import importlib.util, json
from pathlib import Path
spec = importlib.util.spec_from_file_location('packager', ${JSON.stringify(path.resolve(__dirname, '..', 'scripts', 'package.py'))})
packager = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packager)
root = Path(${JSON.stringify(temp)})
for name in packager.RUNTIME_FILES:
    destination = root / name
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text('known source bytes\\n', encoding='utf-8')
(root / 'manifest.json').write_text(json.dumps({'id':'book-home','version':'0.1.5','entrypoint':'index.html'}))
(root / 'development-secret.txt').write_text('must not be included')
first, digest1 = packager.build_package(root)
first_bytes = first.read_bytes()
second, digest2 = packager.build_package(root)
assert first_bytes == second.read_bytes()
assert digest1 == digest2
contents, version = packager.read_sources(root)
assert packager.verify_package(second, contents, version) == digest2
try:
    packager.build_package(root, root / 'book-home-9.9.9.otzplugin')
    raise AssertionError('version mismatch accepted')
except ValueError:
    pass
(root / 'regex-worker.js').unlink()
try:
    packager.build_package(root)
    raise AssertionError('missing worker accepted')
except ValueError:
    pass
print(json.dumps({'files':len(packager.RUNTIME_FILES),'sha256':digest1}))
`;
    const result = spawnSync(process.env.PYTHON || 'python3', ['-c', code], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).files, 16);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});
