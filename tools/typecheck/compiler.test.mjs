import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { URL } from 'node:url';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));

test('the lint compiler stays separate from the native project compiler', () => {
  const { packages } = read('../../package-lock.json');
  const local = read('package.json').devDependencies.typescript;
  const workspace = read('package.json');
  assert.match(workspace.version, /^[0-9]+[.][0-9]+[.][0-9]+$/);
  assert.equal(packages['tools/typecheck'].version, workspace.version);
  const compiler = packages['tools/typecheck/node_modules/typescript'];
  assert.match(packages['node_modules/typescript'].version, /^6[.]0[.]/);
  assert.match(local, /^7[.]/);
  assert.equal(compiler.version, local);
  assert.ok(compiler.bin.tsc);
  const binaries = Object.entries(compiler.optionalDependencies);
  assert.ok(binaries.length > 0);
  for (const [name, version] of binaries) {
    const binary = packages['node_modules/' + name];
    assert.equal(version, local, name);
    assert.equal(binary.version, local, name);
    assert.match(binary.integrity, /^sha512-/);
  }
});
