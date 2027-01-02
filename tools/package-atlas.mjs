#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MODES = Object.freeze(['standalone', 'dsh', 'bundle']);

const DEFAULT_ROOT = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const MANIFEST_NAME = 'atlas-manifest.json';
const STANDALONE_HTML = 'Atlas-自由画布.html';

// Keep this list in sync with the files generated or copied by tools/build-dsh.mjs.
const PLUGIN_FILES = Object.freeze([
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
].sort());

const STANDALONE_FILES = Object.freeze([
  { source: 'dist/' + STANDALONE_HTML, target: STANDALONE_HTML },
  { source: 'LICENSE', target: 'LICENSE' },
  { source: 'vendor/core-v06/LICENSE', target: 'CORE-LICENSE' },
]);

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function pathExists(file) {
  try {
    fs.lstatSync(file);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

function resolvesToSameEntry(entry) {
  const resolvedParent = fs.realpathSync.native(path.dirname(entry));
  const resolvedEntry = fs.realpathSync.native(entry);
  const expected = path.join(resolvedParent, path.basename(entry));
  return process.platform === 'win32'
    ? resolvedEntry.toLowerCase() === expected.toLowerCase()
    : resolvedEntry === expected;
}

function readRegularSource(root, relativePath) {
  const parts = relativePath.split('/');
  let cursor = root;
  let file;
  for (let index = 0; index < parts.length; index++) {
    cursor = path.join(cursor, parts[index]);
    let stats;
    try {
      stats = fs.lstatSync(cursor);
    } catch (error) {
      throw new Error(`Missing package source: ${relativePath}`, { cause: error });
    }
    let directEntry;
    try {
      directEntry = !stats.isSymbolicLink() && resolvesToSameEntry(cursor);
    } catch (error) {
      throw new Error(`Cannot safely resolve package source: ${relativePath}`, { cause: error });
    }
    if (!directEntry) {
      // On Windows, lstat reports directory junctions as ordinary directories.
      // Comparing against the resolved parent catches junctions as well as symlinks.
      throw new Error(`Refusing symbolic link or junction in package source: ${relativePath}`);
    }
    if (index < parts.length - 1) {
      if (!stats.isDirectory()) {
        throw new Error(`Package source directory is not a directory: ${relativePath}`);
      }
    } else if (!stats.isFile()) {
      throw new Error(`Package source is not a regular file: ${relativePath}`);
    } else {
      file = cursor;
    }
  }

  let descriptor;
  try {
    const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0);
    descriptor = fs.openSync(file, flags);
    if (!fs.fstatSync(descriptor).isFile()) {
      throw new Error(`Package source is not a regular file: ${relativePath}`);
    }
    return fs.readFileSync(descriptor);
  } catch (error) {
    if (error.code === 'ELOOP') {
      throw new Error(`Refusing symbolic link in package source: ${relativePath}`, { cause: error });
    }
    throw error;
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}

function readVersion(root) {
  let metadata;
  try {
    const text = readRegularSource(root, 'package.json').toString('utf8').replace(/^\uFEFF/, '');
    metadata = JSON.parse(text);
  } catch (error) {
    throw new Error(`Cannot read Atlas version from package.json: ${error.message}`, { cause: error });
  }
  if (typeof metadata?.version !== 'string' || !metadata.version.trim()) {
    throw new Error('Atlas package.json has no version');
  }
  return metadata.version;
}

function planFor(mode) {
  const plugin = PLUGIN_FILES.map(file => ({
    source: `dist/dsh-atlas/${file}`,
    target: file,
  }));
  if (mode === 'standalone') return [...STANDALONE_FILES];
  if (mode === 'dsh') return plugin;
  if (mode === 'bundle') {
    return [
      ...STANDALONE_FILES,
      ...plugin.map(entry => ({ ...entry, target: `dsh-atlas/${entry.target}` })),
    ];
  }
  throw new Error(`Unknown packaging mode: ${mode}`);
}

function ensureParentDirectories(parent, created) {
  const missing = [];
  let cursor = parent;
  while (!pathExists(cursor)) {
    missing.push(cursor);
    const upper = path.dirname(cursor);
    if (upper === cursor) break;
    cursor = upper;
  }
  if (pathExists(cursor) && !fs.statSync(cursor).isDirectory()) {
    throw new Error(`Destination parent is not a directory: ${cursor}`);
  }
  for (let index = missing.length - 1; index >= 0; index--) {
    fs.mkdirSync(missing[index]);
    created.push(missing[index]);
  }
}

function isMainModule() {
  if (!process.argv[1]) return false;
  const here = fileURLToPath(import.meta.url);
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(here);
  } catch {
    return path.resolve(process.argv[1]) === here;
  }
}

/**
 * Package Atlas into a new directory.
 *
 * `options.root` and `options.beforeCommit` are test seams used by
 * tools/test-package.mjs. The CLI only supplies the repository and mode.
 */
export function packageAtlas(mode, destination, options = {}) {
  if (!MODES.includes(mode)) {
    throw new Error(`Unknown packaging mode "${mode}". Expected: ${MODES.join(', ')}.`);
  }
  if (typeof destination !== 'string' || !destination.trim()) {
    throw new Error('Destination directory is required.');
  }

  const root = options.root === undefined ? DEFAULT_ROOT : path.resolve(options.root);
  const destinationPath = path.resolve(destination);
  if (pathExists(destinationPath)) {
    throw new Error(`Destination already exists; refusing to overwrite: ${destinationPath}`);
  }

  const version = readVersion(root);
  const plan = planFor(mode)
    .map(entry => {
      const source = readRegularSource(root, entry.source);
      // Match build-dsh.mjs even in older Windows checkouts with a CRLF license.
      const bytes = entry.source === 'LICENSE'
        ? Buffer.from(source.toString('utf8').replaceAll('\r\n', '\n')) : source;
      return { ...entry, bytes, sha256: sha256(bytes) };
    })
    .sort((a, b) => (a.target < b.target ? -1 : a.target > b.target ? 1 : 0));
  if (new Set(plan.map(entry => entry.target)).size !== plan.length) {
    throw new Error('Packaging plan contains duplicate destinations');
  }

  const manifest = {
    version,
    mode,
    files: plan.map(({ target, sha256: digest }) => ({ path: target, sha256: digest })),
  };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const parent = path.dirname(destinationPath);
  const createdParents = [];
  let staging;
  try {
    ensureParentDirectories(parent, createdParents);
    staging = fs.mkdtempSync(path.join(parent, '.atlas-package-'));
    for (const entry of plan) {
      const target = path.join(staging, ...entry.target.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, entry.bytes, { flag: 'wx' });
    }
    fs.writeFileSync(path.join(staging, MANIFEST_NAME), manifestBytes, { flag: 'wx' });

    if (options.beforeCommit !== undefined) {
      if (typeof options.beforeCommit !== 'function') {
        throw new TypeError('beforeCommit must be a function');
      }
      options.beforeCommit({ stage: staging, manifest });
    }
    if (pathExists(destinationPath)) {
      throw new Error(`Destination already exists; refusing to overwrite: ${destinationPath}`);
    }
    fs.renameSync(staging, destinationPath);
    staging = undefined;
    return {
      destination: destinationPath,
      manifest,
      manifestPath: path.join(destinationPath, MANIFEST_NAME),
    };
  } catch (error) {
    const cleanupErrors = [];
    if (staging) {
      try {
        fs.rmSync(staging, { recursive: true, force: true });
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError);
      }
    }
    for (let index = createdParents.length - 1; index >= 0; index--) {
      try {
        fs.rmdirSync(createdParents[index]);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT' && cleanupError.code !== 'ENOTEMPTY' && cleanupError.code !== 'EEXIST') {
          cleanupErrors.push(cleanupError);
        }
      }
    }
    if (cleanupErrors.length) {
      throw new AggregateError(
        [error, ...cleanupErrors],
        `Packaging failed and temporary files could not be fully removed: ${error.message}`,
      );
    }
    throw error;
  }
}

function main(argv) {
  if (argv.length !== 2) {
    throw new Error('Usage: node tools/package-atlas.mjs <standalone|dsh|bundle> <new-directory>');
  }
  const [mode, destination] = argv;
  const result = packageAtlas(mode, destination);
  console.log(`Packaged Atlas ${result.manifest.version} (${mode}) -> ${result.destination}`);
}

if (isMainModule()) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`atlas-package: ${error.message}`);
    process.exitCode = 1;
  }
}
