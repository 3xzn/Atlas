#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageAtlas } from './package-atlas.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const CLI = path.join(ROOT, 'tools', 'package-atlas.mjs');
const DIST = path.join(ROOT, 'dist');
const PLUGIN_DIST = path.join(DIST, 'dsh-atlas');
const HTML = 'Atlas-自由画布.html';
const MANIFEST = 'atlas-manifest.json';
const PLUGIN_FILES = [
  'client.js',
  'CORE-LICENSE',
  'cordis.patch.yml',
  'icon.svg',
  'index.js',
  'LICENSE',
  'locale/en.json',
  'locale/zh.json',
  'package.json',
  'README.md',
  'storage.js',
  'validate.js',
].sort();

if (!fs.existsSync(path.join(DIST, HTML)) || !fs.existsSync(PLUGIN_DIST)) {
  console.error('Missing built artifacts. Run `node tools/build-dsh.mjs` first.');
  process.exit(1);
}

const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function pathExists(file) {
  try {
    fs.lstatSync(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function walkFiles(base, prefix = '') {
  const files = [];
  for (const name of fs.readdirSync(base).sort()) {
    const full = path.join(base, name);
    const relative = prefix ? `${prefix}/${name}` : name;
    const stats = fs.lstatSync(full);
    if (stats.isSymbolicLink()) throw new Error(`Unexpected symbolic link: ${full}`);
    if (stats.isDirectory()) files.push(...walkFiles(full, relative));
    else if (stats.isFile()) files.push(relative);
    else throw new Error(`Unexpected file type: ${full}`);
  }
  return files.sort();
}

function treeState(base) {
  const state = {};
  for (const relative of walkFiles(base)) {
    const full = path.join(base, ...relative.split('/'));
    const stats = fs.statSync(full);
    state[relative] = {
      sha256: sha256(fs.readFileSync(full)),
      size: stats.size,
      mtimeMs: stats.mtimeMs,
    };
  }
  return state;
}

function expectedFiles(mode) {
  const standalone = new Map([
    [HTML, path.join(DIST, HTML)],
    ['LICENSE', path.join(PLUGIN_DIST, 'LICENSE')],
    ['CORE-LICENSE', path.join(ROOT, 'vendor', 'core-v06', 'LICENSE')],
  ]);
  const plugin = new Map(PLUGIN_FILES.map(file => [
    file,
    path.join(PLUGIN_DIST, ...file.split('/')),
  ]));
  if (mode === 'standalone') return standalone;
  if (mode === 'dsh') return plugin;
  if (mode === 'bundle') {
    return new Map([
      ...standalone,
      ...[...plugin].map(([file, source]) => [`dsh-atlas/${file}`, source]),
    ]);
  }
  throw new Error(`Unknown mode: ${mode}`);
}

function verifyPackage(output, mode, expected) {
  assert.equal(fs.lstatSync(output).isDirectory(), true);
  assert.deepEqual(
    walkFiles(output),
    [...expected.keys(), MANIFEST].sort(),
    `${mode}: packaged file set differs from the exact whitelist`,
  );
  for (const [relative, source] of expected) {
    const actual = fs.readFileSync(path.join(output, ...relative.split('/')));
    const wanted = fs.readFileSync(source);
    assert.ok(actual.equals(wanted), `${mode}: ${relative} is not a byte-for-byte copy`);
    assert.equal(sha256(actual), sha256(wanted), `${mode}: ${relative} source hash differs`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(output, MANIFEST), 'utf8'));
  assert.deepEqual(Object.keys(manifest).sort(), ['files', 'mode', 'version']);
  assert.equal(manifest.version, VERSION);
  assert.equal(manifest.mode, mode);
  assert.ok(Array.isArray(manifest.files));
  const listed = manifest.files.map(entry => entry.path);
  assert.deepEqual(listed, [...expected.keys()].sort(), `${mode}: manifest payload list differs`);
  assert.deepEqual(listed, [...listed].sort(), `${mode}: manifest paths are not sorted`);
  assert.equal(new Set(listed).size, listed.length, `${mode}: duplicate manifest paths`);
  for (const entry of manifest.files) {
    assert.deepEqual(Object.keys(entry).sort(), ['path', 'sha256']);
    assert.match(entry.path, /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[^\\]+$/u);
    assert.match(entry.sha256, /^[0-9a-f]{64}$/);
    const bytes = fs.readFileSync(path.join(output, ...entry.path.split('/')));
    assert.equal(entry.sha256, sha256(bytes), `${mode}: manifest hash mismatch for ${entry.path}`);
  }
  assert.equal(listed.includes(MANIFEST), false);
}

function runCli(mode, destination, { quiet = false } = {}) {
  return spawnSync(process.execPath, [CLI, mode, destination], {
    cwd: ROOT,
    stdio: quiet ? ['ignore', 'ignore', 'ignore'] : 'inherit',
    windowsHide: true,
  });
}

function buildFixture(target) {
  fs.mkdirSync(path.join(target, 'vendor', 'core-v06'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(target, 'package.json'));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(target, 'LICENSE'));
  fs.copyFileSync(
    path.join(ROOT, 'vendor', 'core-v06', 'LICENSE'),
    path.join(target, 'vendor', 'core-v06', 'LICENSE'),
  );
  fs.cpSync(DIST, path.join(target, 'dist'), { recursive: true });
}

function writeFixtureFile(root, parts, contents) {
  const target = path.join(root, ...parts);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents);
}

const distBefore = treeState(DIST);
const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-package-test-'));
let checks = 0;
function check(name, run) {
  run();
  checks++;
  console.log(`ok ${checks} - ${name}`);
}

try {
  for (const mode of ['standalone', 'dsh', 'bundle']) {
    check(`CLI packages ${mode} with exact contents and verified hashes`, () => {
      const output = path.join(temporaryRoot, `real-${mode}`);
      const result = runCli(mode, output);
      assert.equal(result.error, undefined, `${mode} could not start: ${result.error?.message}`);
      assert.equal(result.status, 0, `${mode} exited with status ${result.status}`);
      assert.equal(path.dirname(output), temporaryRoot);
      verifyPackage(output, mode, expectedFiles(mode));
      if (mode === 'standalone') {
        assert.equal(fs.existsSync(path.join(output, 'dsh-atlas')), false);
      }
      if (mode === 'dsh') {
        assert.equal(fs.existsSync(path.join(output, HTML)), false);
        assert.equal(fs.existsSync(path.join(output, 'dsh-atlas')), false);
      }
      if (mode === 'bundle') {
        assert.equal(fs.lstatSync(path.join(output, 'dsh-atlas')).isDirectory(), true);
        assert.equal(fs.existsSync(path.join(output, 'dsh-atlas', HTML)), false);
      }
    });
  }

  check('extra source sentinels are excluded in every mode', () => {
    const fixture = path.join(temporaryRoot, 'fixture-with-sentinels');
    buildFixture(fixture);
    fs.writeFileSync(path.join(fixture, 'LICENSE'),
      fs.readFileSync(path.join(PLUGIN_DIST, 'LICENSE'), 'utf8').replaceAll('\n', '\r\n'));
    const sentinels = [
      [['dist', 'PRIVATE-dist-sentinel.txt'], 'dist sentinel'],
      [['dist', 'Atlas-私人工作区.atlas.json'], 'private workspace sentinel'],
      [['dist', 'dsh-atlas', 'PRIVATE-plugin-sentinel.txt'], 'plugin sentinel'],
      [['dist', 'dsh-atlas', '.env'], 'credential sentinel'],
      [['dist', 'dsh-atlas', 'locale', 'fr.json'], 'extra locale sentinel'],
      [['dist', 'dsh-atlas', 'node_modules', 'private', 'index.js'], 'dependency sentinel'],
      [['dist', 'dsh-atlas', 'private-workspace.json'], 'private data sentinel'],
      [['private', 'question-plugin-sentinel.txt'], 'host question plugin sentinel'],
      [['dsh-inquiry', 'plugin.json'], 'sibling plugin sentinel'],
      [['.dsh-meow', 'memory.db-sentinel'], 'private state sentinel'],
    ];
    for (const [parts, contents] of sentinels) writeFixtureFile(fixture, parts, contents);

    for (const mode of ['standalone', 'dsh', 'bundle']) {
      const output = path.join(temporaryRoot, `sentinel-${mode}`);
      packageAtlas(mode, output, { root: fixture });
      verifyPackage(output, mode, expectedFiles(mode));
      for (const relative of walkFiles(output)) {
        assert.doesNotMatch(relative, /sentinel|PRIVATE|private|fr\.json|node_modules|\.env|memory\.db/u);
      }
    }
  });

  check('an existing destination is refused and left untouched', () => {
    for (const mode of ['standalone', 'dsh', 'bundle']) {
      const output = path.join(temporaryRoot, `existing-${mode}`);
      fs.mkdirSync(output);
      const sentinel = path.join(output, 'KEEP.txt');
      fs.writeFileSync(sentinel, 'do not overwrite');
      const before = treeState(output);
      assert.throws(
        () => packageAtlas(mode, output),
        /Destination already exists; refusing to overwrite/iu,
      );
      const result = runCli(mode, output, { quiet: true });
      assert.equal(result.error, undefined, `${mode} could not start: ${result.error?.message}`);
      assert.notEqual(result.status, 0, `${mode} should refuse an existing directory`);
      assert.equal(fs.readFileSync(sentinel, 'utf8'), 'do not overwrite');
      assert.deepEqual(treeState(output), before);
      assert.equal(fs.existsSync(path.join(output, MANIFEST)), false);
    }
    assert.deepEqual(
      fs.readdirSync(temporaryRoot).filter(name => name.startsWith('.atlas-package-')),
      [],
      'refusal must not leave staging directories',
    );
  });

  check('a failed commit cleans all staged files and never creates the destination', () => {
    const parent = path.join(temporaryRoot, 'failure-parent');
    fs.mkdirSync(parent);
    const destination = path.join(parent, 'result');
    let stagedFiles;
    assert.throws(() => packageAtlas('bundle', destination, {
      root: ROOT,
      beforeCommit({ stage, manifest }) {
        stagedFiles = walkFiles(stage);
        assert.equal(manifest.mode, 'bundle');
        throw new Error('simulated commit failure');
      },
    }), /simulated commit failure/);
    assert.ok(stagedFiles.includes(MANIFEST));
    assert.ok(stagedFiles.includes('dsh-atlas/client.js'));
    assert.equal(pathExists(destination), false);
    assert.deepEqual(fs.readdirSync(parent), []);
  });

  check('a source directory symlink is rejected without leftovers', () => {
    const fixture = path.join(temporaryRoot, 'fixture-with-symlink');
    buildFixture(fixture);
    const locale = path.join(fixture, 'dist', 'dsh-atlas', 'locale');
    const moved = path.join(temporaryRoot, 'moved-locale');
    fs.renameSync(locale, moved);
    try {
      fs.symlinkSync(moved, locale, process.platform === 'win32' ? 'junction' : 'dir');
    } catch (error) {
      if (['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) {
        console.log('skip - symlinks are unavailable in this environment');
        return;
      }
      throw error;
    }
    const parent = path.join(temporaryRoot, 'symlink-parent');
    fs.mkdirSync(parent);
    const destination = path.join(parent, 'result');
    assert.throws(
      () => packageAtlas('dsh', destination, { root: fixture }),
      /symlink|symbolic link/iu,
    );
    assert.equal(pathExists(destination), false);
    assert.deepEqual(fs.readdirSync(parent), []);
  });

  assert.deepEqual(treeState(DIST), distBefore, 'tests must not change existing dist files');
} finally {
  fs.rmSync(temporaryRoot, { recursive: true, force: true });
}

assert.equal(pathExists(temporaryRoot), false, 'temporary test directory must be removed');
console.log(`PASS ${checks} packaging checks; isolated temporary directory removed; dist unchanged`);
