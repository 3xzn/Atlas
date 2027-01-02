// Atlas dual-engine prototype: SQLite FTS5/LIKE search + edge neighborhoods.
// Node 24 built-ins only. Synthetic data belongs in the caller; tests use temp dirs.

import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const LIBRARY_SCHEMA_VERSION = 1;
export const CURSOR_FORMAT_VERSION = 1;

const SEARCH_DEFAULT_LIMIT = 50;
const SEARCH_MAX_LIMIT = 500;
const GET_MANY_MAX = 1000;
const CHANGES_DEFAULT_LIMIT = 100;
const CHANGES_MAX_LIMIT = 1000;
const NEIGHBORHOOD_DEFAULT_LIMIT = 200;
const NEIGHBORHOOD_MAX_LIMIT = 1000;
const NEIGHBORHOOD_MAX_DEPTH = 6;
const INGEST_DEFAULT_BATCH = 2000;
const INGEST_MAX_BATCH = 10000;

const QUESTION_FIELDS =
  'id, title, body, source, source_id AS sourceId, revision, ' +
  'content_hash AS contentHash, updated_at AS updatedAt';
const JOINED_QUESTION_FIELDS =
  'q.id AS id, q.title AS title, q.body AS body, q.source AS source, ' +
  'q.source_id AS sourceId, q.revision AS revision, ' +
  'q.content_hash AS contentHash, q.updated_at AS updatedAt';

const SCHEMA_SQL = `
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  source_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  revision INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (source, source_id)
);
CREATE INDEX questions_by_source ON questions(source, id);

CREATE VIRTUAL TABLE questions_fts USING fts5(
  title, body, source,
  content='', contentless_delete=1,
  tokenize='unicode61'
);

CREATE TABLE edges (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  relation TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX edges_from ON edges(from_id, id);
CREATE INDEX edges_to ON edges(to_id, id);

CREATE TABLE change_log (
  version INTEGER PRIMARY KEY,
  entity TEXT NOT NULL CHECK (entity IN ('question', 'graph')),
  op TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
  entity_id TEXT NOT NULL,
  source TEXT,
  source_id TEXT,
  revision INTEGER,
  content_hash TEXT,
  changed_at TEXT NOT NULL,
  detail TEXT
) WITHOUT ROWID;
`;

export class LibraryError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'LibraryError';
    this.code = code;
    this.details = details;
  }
}

function invalid(message, code = 'INVALID_ARGUMENT', details = {}) {
  return new LibraryError(code, message, details);
}

function normalizeString(value, name, maxCodePoints) {
  if (typeof value !== 'string') throw invalid(`${name} must be a string`);
  const normalized = value.normalize('NFC').trim();
  if (!normalized) throw invalid(`${name} must not be empty`);
  if (Array.from(normalized).length > maxCodePoints) {
    throw invalid(`${name} exceeds ${maxCodePoints} characters`);
  }
  return normalized;
}

function normalizeIdentityPart(value, name) {
  return normalizeString(value, name, 500);
}

function normalizeId(value, name) {
  return normalizeString(value, name, 500);
}

function normalizeLimit(value, name, { defaultValue, max, min = 1 }) {
  if (value === undefined) return defaultValue;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw invalid(`${name} must be an integer from ${min} to ${max}`);
  }
  return value;
}

function normalizeQuery(value) {
  if (typeof value !== 'string') throw invalid('query must be a string');
  const normalized = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!normalized) throw invalid('query must not be empty');
  if (Array.from(normalized).length > 500) throw invalid('query exceeds 500 characters');
  return normalized;
}

function assertOptions(value, name = 'options') {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalid(`${name} must be an object`);
  }
  return value;
}

/**
 * Stable public question ID. Identity is the logical (source, sourceId) pair,
 * never a database-local rowid. The same pair yields this ID in every library.
 */
export function questionId(source, sourceId) {
  const sourceText = normalizeIdentityPart(source, 'source');
  const sourceIdText = normalizeIdentityPart(sourceId, 'sourceId');
  const digest = createHash('sha256')
    .update('atlas.library.question.v1\0')
    .update(JSON.stringify([sourceText, sourceIdText]))
    .digest('hex');
  return `q_${digest}`;
}

function edgeIdFor(from, to, relation) {
  const digest = createHash('sha256')
    .update('atlas.library.edge.v1\0')
    .update(JSON.stringify([from, to, relation]))
    .digest('hex');
  return `e_${digest.slice(0, 32)}`;
}

function normalizeRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw invalid('A question record must be an object');
  }
  const source = normalizeIdentityPart(record.source, 'record.source');
  const sourceId = normalizeIdentityPart(record.sourceId, 'record.sourceId');
  const title = normalizeString(record.title, 'record.title', 2000);
  const body = normalizeString(record.body, 'record.body', 100000);
  const id = questionId(source, sourceId);
  if (record.id !== undefined && record.id !== id) {
    throw invalid('record.id does not match the stable identity of source/sourceId', 'IDENTITY_MISMATCH');
  }
  const contentHash = createHash('sha256')
    .update('atlas.library.content.v1\0')
    .update(JSON.stringify([title, body]))
    .digest('hex');
  return { id, source, sourceId, title, body, contentHash };
}

function normalizeEdge(edge) {
  if (!edge || typeof edge !== 'object' || Array.isArray(edge)) {
    throw invalid('An edge must be an object');
  }
  const from = normalizeId(edge.from, 'edge.from');
  const to = normalizeId(edge.to, 'edge.to');
  const relation = edge.relation === undefined
    ? 'related'
    : normalizeString(edge.relation, 'edge.relation', 100);
  const id = edge.id === undefined
    ? edgeIdFor(from, to, relation)
    : normalizeId(edge.id, 'edge.id');
  return { id, from, to, relation };
}

function encodeCursor(payload) {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

function decodeCursor(token) {
  if (typeof token !== 'string' || token.length < 2 || token.length > 8192) {
    throw invalid('Cursor is malformed', 'INVALID_CURSOR');
  }
  try {
    const bytes = Buffer.from(token, 'base64url');
    if (bytes.toString('base64url') !== token) throw new Error('non-canonical base64url');
    const payload = JSON.parse(bytes.toString('utf8'));
    if (
      !payload || typeof payload !== 'object' || Array.isArray(payload) ||
      payload.v !== CURSOR_FORMAT_VERSION || typeof payload.k !== 'string'
    ) {
      throw new Error('unsupported cursor envelope');
    }
    return payload;
  } catch {
    throw invalid('Cursor is malformed or from an unsupported format', 'INVALID_CURSOR');
  }
}

function sameEpoch(page, current, currentVersion, label) {
  if (page.epoch !== current) {
    throw new LibraryError(
      'STALE_CURSOR',
      `${label} cursor belongs to an earlier recovery epoch; start a new query`,
      { reason: 'epoch', cursorEpoch: page.epoch, currentEpoch: current, currentVersion },
    );
  }
}

// FTS5 unicode61 sees a contiguous CJK sentence as one token, so index each
// letter/number code point as its own token. A quoted token phrase then means
// "these characters occur consecutively". Punctuation and whitespace are
// omitted from the FTS path. This is much smaller and faster than trigrams at 1M.
function searchTokens(text) {
  const tokens = [];
  for (const char of text.normalize('NFKC')) {
    if (/[\p{L}\p{N}]/u.test(char)) tokens.push(char);
  }
  return tokens;
}

function ftsText(text) {
  return searchTokens(text).join(' ');
}

function ftsPhrase(tokens) {
  return `"${tokens.join(' ')}"`;
}

function likePattern(query) {
  return `%${query.replace(/[!%_]/g, '!$&')}%`;
}

function plainQuestion(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    source: row.source,
    sourceId: row.sourceId,
    revision: Number(row.revision),
    contentHash: row.contentHash,
    updatedAt: row.updatedAt,
  };
}

function plainChange(row) {
  const change = {
    version: Number(row.version),
    entity: row.entity,
    op: row.op,
    id: row.entityId,
    at: row.at,
  };
  if (row.source !== null) {
    change.source = row.source;
    change.sourceId = row.sourceId;
    change.revision = Number(row.revision);
    change.hash = row.contentHash;
  }
  if (row.detail !== null) change.detail = JSON.parse(row.detail);
  return change;
}

function fsPath(value, name) {
  if (typeof value !== 'string' || !value.trim() || value === ':memory:') {
    throw invalid(`${name} must be a file path`);
  }
  return path.resolve(value);
}

function assertTargetFree(targetPath) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    if (fs.existsSync(`${targetPath}${suffix}`)) {
      throw new LibraryError('TARGET_EXISTS', 'Target path or one of its SQLite sidecars already exists', {
        target: targetPath,
      });
    }
  }
}

function cleanupFreshFile(targetPath) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    fs.rmSync(`${targetPath}${suffix}`, { force: true });
  }
}

function makeStandaloneBackup(targetPath) {
  // A backup file must be readable without the source's live WAL/SHM pair.
  const db = new DatabaseSync(targetPath);
  try {
    db.exec('PRAGMA journal_mode = DELETE');
  } finally {
    db.close();
  }
}

function inspectDatabase(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new LibraryError('BACKUP_INVALID', 'Database file does not exist', { path: filePath });
  }
  let db;
  try {
    db = new DatabaseSync(filePath);
    const checks = db.prepare('PRAGMA integrity_check').all().map((row) => Object.values(row)[0]);
    if (checks.length !== 1 || checks[0] !== 'ok') {
      throw new LibraryError('BACKUP_INVALID', 'SQLite integrity_check failed', { checks });
    }
    const meta = db.prepare('SELECT key, value FROM meta').all();
    const values = Object.fromEntries(meta.map((row) => [row.key, row.value]));
    const version = Number(values.version);
    if (
      values.schema_version !== String(LIBRARY_SCHEMA_VERSION) ||
      typeof values.library_id !== 'string' ||
      typeof values.epoch !== 'string' ||
      !Number.isSafeInteger(version) || version < 0
    ) {
      throw new LibraryError('BACKUP_INVALID', 'File is not a compatible Atlas question library');
    }
    const questions = Number(db.prepare('SELECT COUNT(*) AS n FROM questions').get().n);
    const edges = Number(db.prepare('SELECT COUNT(*) AS n FROM edges').get().n);
    return {
      path: filePath,
      libraryId: values.library_id,
      epoch: values.epoch,
      version,
      questions,
      edges,
      integrity: 'ok',
    };
  } catch (error) {
    if (error instanceof LibraryError) throw error;
    throw new LibraryError('BACKUP_INVALID', `Could not validate database: ${error.message}`);
  } finally {
    if (db) db.close();
  }
}

function initializeDatabase(db) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(SCHEMA_SQL);
    const insert = db.prepare('INSERT INTO meta(key, value) VALUES(?, ?)');
    insert.run('schema_version', String(LIBRARY_SCHEMA_VERSION));
    insert.run('library_id', randomUUID());
    insert.run('epoch', randomUUID());
    insert.run('version', '0');
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* preserve the original error */ }
    throw error;
  }
}

/**
 * Open or create a question library. Pass { readOnly: true } for a reader.
 * WAL and NORMAL synchronous mode are used for writable libraries.
 */
export function openLibrary(filePath, options = {}) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw invalid('filePath must be a non-empty string');
  }
  const opts = assertOptions(options, 'open options');
  if (opts.readOnly !== undefined && typeof opts.readOnly !== 'boolean') {
    throw invalid('readOnly must be a boolean');
  }
  const readOnly = opts.readOnly === true;
  const memory = filePath === ':memory:';
  const absolute = memory ? filePath : path.resolve(filePath);
  if (!memory && !readOnly) fs.mkdirSync(path.dirname(absolute), { recursive: true });

  let db;
  try {
    db = new DatabaseSync(absolute, readOnly ? { readOnly: true } : {});
    db.exec('PRAGMA busy_timeout = 5000');
    db.exec('PRAGMA foreign_keys = ON');
    if (!readOnly) {
      db.exec('PRAGMA journal_mode = WAL');
      db.exec('PRAGMA synchronous = NORMAL');
    }
    const objects = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    ).all().map((row) => row.name);
    if (objects.length === 0) {
      if (readOnly) throw new LibraryError('NOT_FOUND', 'Library does not exist or is empty', { path: absolute });
      initializeDatabase(db);
    } else if (!objects.includes('meta')) {
      throw new LibraryError('SCHEMA_UNSUPPORTED', 'SQLite file is not an Atlas question library', { path: absolute });
    }
    const getMeta = db.prepare('SELECT value FROM meta WHERE key = ?');
    const schemaVersion = getMeta.get('schema_version')?.value;
    const libraryId = getMeta.get('library_id')?.value;
    const epoch = getMeta.get('epoch')?.value;
    const rawVersion = getMeta.get('version')?.value;
    const version = Number(rawVersion);
    if (
      schemaVersion !== String(LIBRARY_SCHEMA_VERSION) || typeof libraryId !== 'string' ||
      typeof epoch !== 'string' || !Number.isSafeInteger(version) || version < 0
    ) {
      throw new LibraryError('SCHEMA_UNSUPPORTED', 'Library metadata is missing or from an unsupported schema', {
        schemaVersion,
      });
    }
    // Only the synthetic lab opts in. Keep the baseline reader/writer unchanged.
    if (opts.fastRead === true && !readOnly) throw invalid('fastRead requires readOnly');
    if (opts.fastRead === true) db.exec('PRAGMA mmap_size = 2147418112');
    const library = new Library(absolute, db, readOnly);
    library.fastRead = opts.fastRead === true;
    return library;
  } catch (error) {
    try { if (db) db.close(); } catch { /* preserve the original error */ }
    if (error instanceof LibraryError) throw error;
    throw new LibraryError('OPEN_FAILED', `Could not open library: ${error.message}`, { path: absolute });
  }
}

export class Library {
  constructor(filePath, db, readOnly) {
    this._file = filePath;
    this._db = db;
    this._readOnly = readOnly;
    this._closed = false;
    this._metaStmt = db.prepare('SELECT value FROM meta WHERE key = ?');
    this.libraryId = this._meta('library_id');

    this._getQuestionStmt = db.prepare(`SELECT ${QUESTION_FIELDS} FROM questions WHERE id = ?`);
    this._findExistingStmt = db.prepare(
      'SELECT rowid AS rowid, revision, content_hash AS contentHash FROM questions WHERE id = ?',
    );
    this._insertQuestionStmt = db.prepare(
      'INSERT INTO questions(id, source, source_id, title, body, revision, content_hash, updated_at) ' +
      'VALUES(?, ?, ?, ?, ?, ?, ?, ?)',
    );
    this._updateQuestionStmt = db.prepare(
      'UPDATE questions SET title = ?, body = ?, revision = ?, content_hash = ?, updated_at = ? WHERE id = ?',
    );
    this._deleteQuestionStmt = db.prepare('DELETE FROM questions WHERE id = ?');
    this._getRowidStmt = db.prepare('SELECT rowid AS rowid FROM questions WHERE id = ?');
    this._insertFtsStmt = db.prepare(
      'INSERT INTO questions_fts(rowid, title, body, source) VALUES(?, ?, ?, ?)',
    );
    this._deleteFtsStmt = db.prepare('DELETE FROM questions_fts WHERE rowid = ?');
    this._insertQuestionLogStmt = db.prepare(
      'INSERT INTO change_log(version, entity, op, entity_id, source, source_id, revision, content_hash, changed_at, detail) ' +
      "VALUES(?, 'question', ?, ?, ?, ?, ?, ?, ?, NULL)",
    );
    this._insertGraphLogStmt = db.prepare(
      'INSERT INTO change_log(version, entity, op, entity_id, source, source_id, revision, content_hash, changed_at, detail) ' +
      "VALUES(?, 'graph', 'upsert', 'graph', NULL, NULL, NULL, NULL, ?, ?)",
    );
    this._setVersionStmt = db.prepare("UPDATE meta SET value = ? WHERE key = 'version'");
    this._setEpochStmt = db.prepare("UPDATE meta SET value = ? WHERE key = 'epoch'");
    this._insertEdgeStmt = db.prepare(
      'INSERT OR IGNORE INTO edges(id, from_id, to_id, relation) VALUES(?, ?, ?, ?)',
    );
    this._getEdgeStmt = db.prepare('SELECT id, from_id, to_id, relation FROM edges WHERE id = ?');
    this._ftsCountStmt = db.prepare('SELECT COUNT(*) AS n FROM questions_fts WHERE questions_fts MATCH ?');
    this._ftsPageStmt = db.prepare(
      `SELECT ${JOINED_QUESTION_FIELDS} FROM questions_fts ` +
      'JOIN questions q ON q.rowid = questions_fts.rowid ' +
      'WHERE questions_fts MATCH ? ORDER BY bm25(questions_fts) ASC, q.id ASC LIMIT ? OFFSET ?',
    );
    const likeWhere = "(q.title LIKE ? ESCAPE '!' OR q.body LIKE ? ESCAPE '!' OR q.source LIKE ? ESCAPE '!')";
    const candidate = 'FROM questions_fts JOIN questions q ON q.rowid=questions_fts.rowid ' +
      'WHERE questions_fts MATCH ? AND ' + likeWhere;
    this._candidateCount = db.prepare('SELECT COUNT(*) AS n ' + candidate);
    this._candidatePage = db.prepare(
      'SELECT ' + JOINED_QUESTION_FIELDS + ' ' + candidate +
      " ORDER BY CASE WHEN q.title LIKE ? ESCAPE '!' THEN 0 WHEN q.body LIKE ? ESCAPE '!' THEN 1 ELSE 2 END, q.id ASC LIMIT ? OFFSET ?",
    );
    this._likeCountStmt = db.prepare(`SELECT COUNT(*) AS n FROM questions q WHERE ${likeWhere}`);
    this._likePageStmt = db.prepare(
      `SELECT ${JOINED_QUESTION_FIELDS} FROM questions q WHERE ${likeWhere} ` +
      "ORDER BY CASE WHEN q.title LIKE ? ESCAPE '!' THEN 0 WHEN q.body LIKE ? ESCAPE '!' THEN 1 ELSE 2 END, q.id ASC " +
      'LIMIT ? OFFSET ?',
    );
  }

  get path() {
    return this._file;
  }

  get readOnly() {
    return this._readOnly;
  }

  get version() {
    this._assertOpen();
    return Number(this._meta('version'));
  }

  get epoch() {
    this._assertOpen();
    return this._meta('epoch');
  }

  _assertOpen() {
    if (this._closed) throw new LibraryError('CLOSED', 'Library is closed');
  }

  _assertWritable(method) {
    this._assertOpen();
    if (this._readOnly) throw new LibraryError('READ_ONLY', `${method} is not available on a read-only library`);
  }

  _meta(key) {
    const row = this._metaStmt.get(key);
    if (!row) throw new LibraryError('SCHEMA_UNSUPPORTED', `Missing library metadata key: ${key}`);
    return row.value;
  }

  _setVersion(version) {
    this._setVersionStmt.run(String(version));
  }

  _transaction(work) {
    this._db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this._db.exec('COMMIT');
      return result;
    } catch (error) {
      try { this._db.exec('ROLLBACK'); } catch { /* preserve the original error */ }
      throw error;
    }
  }

  _applyUpsert(record, versionIfChanged, now) {
    const existing = this._findExistingStmt.get(record.id);
    if (!existing) {
      const inserted = this._insertQuestionStmt.run(
        record.id, record.source, record.sourceId, record.title, record.body,
        1, record.contentHash, now,
      );
      this._insertFtsStmt.run(
        Number(inserted.lastInsertRowid), ftsText(record.title), ftsText(record.body), ftsText(record.source),
      );
      this._insertQuestionLogStmt.run(
        versionIfChanged, 'upsert', record.id, record.source, record.sourceId, 1, record.contentHash, now,
      );
      return { status: 'inserted', revision: 1, changed: true };
    }
    if (existing.contentHash === record.contentHash) {
      return { status: 'unchanged', revision: Number(existing.revision), changed: false };
    }
    const revision = Number(existing.revision) + 1;
    this._updateQuestionStmt.run(
      record.title, record.body, revision, record.contentHash, now, record.id,
    );
    const rowid = Number(existing.rowid);
    this._deleteFtsStmt.run(rowid);
    this._insertFtsStmt.run(rowid, ftsText(record.title), ftsText(record.body), ftsText(record.source));
    this._insertQuestionLogStmt.run(
      versionIfChanged, 'upsert', record.id, record.source, record.sourceId, revision, record.contentHash, now,
    );
    return { status: 'updated', revision, changed: true };
  }

  /**
   * Insert or update one question. Re-sending identical title/body is a no-op.
   * A changed title/body increments revision and the library version.
   */
  upsert(record) {
    this._assertWritable('upsert');
    const normalized = normalizeRecord(record);
    return this._transaction(() => {
      let version = Number(this._meta('version'));
      const now = new Date().toISOString();
      const result = this._applyUpsert(normalized, version + 1, now);
      if (result.changed) {
        version += 1;
        this._setVersion(version);
      }
      return {
        id: normalized.id,
        status: result.status,
        revision: result.revision,
        hash: normalized.contentHash,
        version,
      };
    });
  }

  /**
   * Apply records in batches. Each batch is one SQLite transaction and atomic.
   * Every changed question gets its own consecutive version and change-log row.
   */
  ingest(records, options = {}) {
    this._assertWritable('ingest');
    if (records === null || records === undefined || typeof records[Symbol.iterator] !== 'function' || typeof records === 'string') {
      throw invalid('records must be an iterable of question objects');
    }
    const opts = assertOptions(options);
    const batchSize = opts.batchSize === undefined
      ? INGEST_DEFAULT_BATCH
      : normalizeLimit(opts.batchSize, 'batchSize', { max: INGEST_MAX_BATCH });
    let inserted = 0;
    let updated = 0;
    let unchanged = 0;
    let batches = 0;
    let batch = [];
    let latestVersion = this.version;

    const flush = () => {
      if (batch.length === 0) return;
      const normalizedBatch = batch.map(normalizeRecord);
      batch = [];
      latestVersion = this._transaction(() => {
        let version = Number(this._meta('version'));
        const now = new Date().toISOString();
        for (const record of normalizedBatch) {
          const outcome = this._applyUpsert(record, version + 1, now);
          if (outcome.changed) version += 1;
          if (outcome.status === 'inserted') inserted += 1;
          else if (outcome.status === 'updated') updated += 1;
          else unchanged += 1;
        }
        this._setVersion(version);
        return version;
      });
      batches += 1;
    };

    for (const record of records) {
      batch.push(record);
      if (batch.length >= batchSize) flush();
    }
    flush();
    return { inserted, updated, unchanged, total: inserted + updated + unchanged, version: latestVersion, batches };
  }

  /** Alias of ingest(); returns the same summary. */
  upsertMany(records, options = {}) {
    return this.ingest(records, options);
  }

  /** Fetch one question, or null if it does not exist in this version. */
  get(id) {
    this._assertOpen();
    const key = normalizeId(id, 'id');
    return plainQuestion(this._getQuestionStmt.get(key));
  }

  /**
   * Fetch up to 1000 IDs. `items` is aligned one-for-one with `ids` and uses
   * null for a miss; `missing` lists unique misses in first-seen order.
   */
  getMany(ids) {
    this._assertOpen();
    if (!Array.isArray(ids)) throw invalid('ids must be an array');
    if (ids.length > GET_MANY_MAX) throw invalid(`getMany accepts at most ${GET_MANY_MAX} IDs`);
    const keys = ids.map((id, index) => normalizeId(id, `ids[${index}]`));
    const version = this.version;
    if (keys.length === 0) return { version, items: [], missing: [] };
    const unique = [...new Set(keys)];
    const placeholders = unique.map(() => '?').join(', ');
    const rows = this._db.prepare(`SELECT ${QUESTION_FIELDS} FROM questions WHERE id IN (${placeholders})`).all(...unique);
    const byId = new Map(rows.map((row) => [row.id, plainQuestion(row)]));
    const items = keys.map((key) => byId.get(key) ?? null);
    const missing = [];
    const seenMissing = new Set();
    keys.forEach((key, index) => {
      if (items[index] === null && !seenMissing.has(key)) {
        seenMissing.add(key);
        missing.push(key);
      }
    });
    return { version, items, missing };
  }

  /** Delete one question and its edges via ON DELETE CASCADE. Missing IDs are a no-op. */
  remove(id) {
    this._assertWritable('remove');
    const key = normalizeId(id, 'id');
    return this._transaction(() => {
      const current = Number(this._meta('version'));
      const existing = plainQuestion(this._getQuestionStmt.get(key));
      if (!existing) return { id: key, removed: false, version: current };
      const now = new Date().toISOString();
      const rowid = Number(this._getRowidStmt.get(key).rowid);
      this._deleteQuestionStmt.run(key);
      this._deleteFtsStmt.run(rowid);
      const version = current + 1;
      this._insertQuestionLogStmt.run(
        version, 'delete', key, existing.source, existing.sourceId, existing.revision, existing.contentHash, now,
      );
      this._setVersion(version);
      return { id: key, removed: true, version };
    });
  }

  /**
   * Paginated literal search. Queries of 3+ letter/number tokens use FTS5
   * unicode61 phrase search; shorter queries use the SQLite LIKE fallback.
   * A cursor pins library + epoch + version + query + limit + offset.
   */
  search(query, options = {}) {
    this._assertOpen();
    const opts = assertOptions(options);
    const normalizedQuery = normalizeQuery(query);
    const queryFingerprint = createHash('sha256').update(normalizedQuery).digest('hex').slice(0, 32);
    const libraryId = this.libraryId;
    const epoch = this.epoch;
    const version = this.version;
    let limit;
    let offset = 0;
    if (opts.cursor !== undefined && opts.cursor !== null) {
      const cursor = decodeCursor(opts.cursor);
      if (cursor.k !== 'search') throw invalid('Cursor is not a search cursor', 'INVALID_CURSOR');
      if (cursor.lib !== libraryId) {
        throw new LibraryError('CURSOR_LIBRARY_MISMATCH', 'Cursor belongs to a different library', {
          cursorLibraryId: cursor.lib, currentLibraryId: libraryId,
        });
      }
      sameEpoch(cursor, epoch, version, 'Search');
      if (cursor.rev !== version) {
        throw new LibraryError('STALE_CURSOR', 'Library version changed after this cursor was issued', {
          reason: 'version', cursorVersion: cursor.rev, currentVersion: version,
        });
      }
      if (cursor.q !== queryFingerprint) {
        throw new LibraryError('CURSOR_MISMATCH', 'Cursor was issued for a different query');
      }
      if (!Number.isInteger(cursor.lim) || cursor.lim < 1 || cursor.lim > SEARCH_MAX_LIMIT ||
          !Number.isInteger(cursor.off) || cursor.off < 0) {
        throw invalid('Cursor pagination fields are invalid', 'INVALID_CURSOR');
      }
      if (opts.limit !== undefined && opts.limit !== cursor.lim) {
        throw new LibraryError('CURSOR_MISMATCH', 'Cursor was issued with a different page limit');
      }
      limit = cursor.lim;
      offset = cursor.off;
    } else {
      limit = normalizeLimit(opts.limit, 'limit', { defaultValue: SEARCH_DEFAULT_LIMIT, max: SEARCH_MAX_LIMIT });
    }

    const queryTokens = searchTokens(normalizedQuery);
    const useFts = queryTokens.length >= 3;
    const indexedPair = this.fastRead && /^[\u4e00-\u9fff]{2}$/u.test(normalizedQuery);
    let total;
    let rows;
    if (useFts) {
      const match = ftsPhrase(queryTokens);
      total = Number(this._ftsCountStmt.get(match).n);
      rows = this._ftsPageStmt.all(match, limit + 1, offset).map(plainQuestion);
    } else if (indexedPair) {
      // Recheck original fields: tokenization removes punctuation and spaces.
      const pattern = likePattern(normalizedQuery);
      const params = [ftsPhrase(queryTokens), pattern, pattern, pattern];
      total = Number(this._candidateCount.get(...params).n);
      rows = this._candidatePage.all(...params, pattern, pattern, limit + 1, offset).map(plainQuestion);
    } else {
      const pattern = likePattern(normalizedQuery);
      total = Number(this._likeCountStmt.get(pattern, pattern, pattern).n);
      rows = this._likePageStmt
        .all(pattern, pattern, pattern, pattern, pattern, limit + 1, offset)
        .map(plainQuestion);
    }
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    const nextCursor = hasMore
      ? encodeCursor({
          v: CURSOR_FORMAT_VERSION, k: 'search', lib: libraryId, epoch, rev: version,
          q: queryFingerprint, lim: limit, off: offset + limit,
        })
      : null;
    return {
      libraryId,
      epoch,
      version,
      query: normalizedQuery,
      engine: useFts ? 'fts5-unicode61-char' : indexedPair ? 'fts5-filter-like' : 'like',
      items,
      page: { limit, offset, total, count: items.length, hasMore },
      nextCursor,
    };
  }

  /**
   * Insert graph edges. The whole iterable is one transaction and one graph
   * change-log event. Existing identical edge IDs are skipped; conflicting IDs
   * roll the batch back. Missing endpoints raise MISSING_ENDPOINT.
   */
  addEdges(edges) {
    this._assertWritable('addEdges');
    if (edges === null || edges === undefined || typeof edges[Symbol.iterator] !== 'function' || typeof edges === 'string') {
      throw invalid('edges must be an iterable of edge objects');
    }
    return this._transaction(() => {
      const current = Number(this._meta('version'));
      const now = new Date().toISOString();
      let added = 0;
      let skipped = 0;
      for (const raw of edges) {
        const edge = normalizeEdge(raw);
        let result;
        try {
          result = this._insertEdgeStmt.run(edge.id, edge.from, edge.to, edge.relation);
        } catch (error) {
          if (String(error.message).includes('FOREIGN KEY constraint failed')) {
            throw new LibraryError('MISSING_ENDPOINT', 'Both edge endpoints must exist in this library', {
              edgeId: edge.id, from: edge.from, to: edge.to,
            });
          }
          throw error;
        }
        if (Number(result.changes) > 0) {
          added += 1;
        } else {
          const existing = this._getEdgeStmt.get(edge.id);
          if (!existing || existing.from_id !== edge.from || existing.to_id !== edge.to || existing.relation !== edge.relation) {
            throw new LibraryError('EDGE_CONFLICT', 'Edge ID already exists with different endpoints or relation', {
              edgeId: edge.id,
            });
          }
          skipped += 1;
        }
      }
      let version = current;
      if (added > 0) {
        version = current + 1;
        this._insertGraphLogStmt.run(version, now, JSON.stringify({ edgesAdded: added }));
        this._setVersion(version);
      }
      return { added, skipped, version };
    });
  }

  addEdge(edge) {
    this._assertWritable('addEdge');
    const normalized = normalizeEdge(edge);
    const result = this.addEdges([normalized]);
    return { id: normalized.id, added: result.added > 0, skipped: result.skipped, version: result.version };
  }

  _adjacency(frontier, direction) {
    const placeholders = frontier.map(() => '?').join(', ');
    if (direction === 'out') {
      return this._db.prepare(
        `SELECT id, from_id, to_id, relation FROM edges WHERE from_id IN (${placeholders}) ORDER BY id`,
      ).all(...frontier);
    }
    if (direction === 'in') {
      return this._db.prepare(
        `SELECT id, from_id, to_id, relation FROM edges WHERE to_id IN (${placeholders}) ORDER BY id`,
      ).all(...frontier);
    }
    return this._db.prepare(
      `SELECT id, from_id, to_id, relation FROM edges WHERE from_id IN (${placeholders}) ` +
      `UNION SELECT id, from_id, to_id, relation FROM edges WHERE to_id IN (${placeholders}) ORDER BY id`,
    ).all(...frontier, ...frontier);
  }

  /**
   * Breadth-first neighborhood over durable edges, bounded by depth and node
   * limit (the center counts toward limit). Nodes carry a `distance` field.
   * `truncated` is true when another reachable node was cut by the limit.
   */
  neighborhood(id, options = {}) {
    this._assertOpen();
    const key = normalizeId(id, 'id');
    const opts = assertOptions(options);
    const depth = normalizeLimit(opts.depth, 'depth', {
      defaultValue: 1, min: 0, max: NEIGHBORHOOD_MAX_DEPTH,
    });
    const direction = opts.direction === undefined ? 'both' : opts.direction;
    if (!['both', 'in', 'out'].includes(direction)) {
      throw invalid("direction must be 'both', 'in', or 'out'");
    }
    const limit = normalizeLimit(opts.limit, 'limit', {
      defaultValue: NEIGHBORHOOD_DEFAULT_LIMIT, max: NEIGHBORHOOD_MAX_LIMIT,
    });
    const libraryId = this.libraryId;
    const epoch = this.epoch;
    const version = this.version;
    if (!this._getQuestionStmt.get(key)) {
      throw new LibraryError('QUESTION_NOT_FOUND', 'Neighborhood center does not exist', { id: key });
    }

    const distanceById = new Map([[key, 0]]);
    const order = [key];
    let frontier = [key];
    let truncated = false;
    const touchedEdges = new Map();
    for (let distance = 0; distance < depth && frontier.length > 0 && !truncated; distance += 1) {
      const frontierSet = new Set(frontier);
      const rows = this._adjacency(frontier, direction);
      const nextFrontier = [];
      for (const row of rows) {
        touchedEdges.set(row.id, { id: row.id, from: row.from_id, to: row.to_id, relation: row.relation });
        const candidates = [];
        if (direction === 'out') {
          candidates.push(row.to_id);
        } else if (direction === 'in') {
          candidates.push(row.from_id);
        } else {
          if (frontierSet.has(row.from_id)) candidates.push(row.to_id);
          if (frontierSet.has(row.to_id)) candidates.push(row.from_id);
        }
        for (const candidate of candidates) {
          if (distanceById.has(candidate)) continue;
          if (distanceById.size >= limit) {
            truncated = true;
            break;
          }
          distanceById.set(candidate, distance + 1);
          order.push(candidate);
          nextFrontier.push(candidate);
        }
        if (truncated) break;
      }
      frontier = nextFrontier;
    }
    const batch = this.getMany(order);
    const nodes = batch.items.map((question, index) => ({
      ...question,
      distance: distanceById.get(order[index]),
    }));
    const edges = [...touchedEdges.values()]
      .filter((edge) => distanceById.has(edge.from) && distanceById.has(edge.to))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return {
      libraryId,
      epoch,
      version,
      center: nodes[0],
      nodes,
      edges,
      depth,
      direction,
      limit,
      truncated,
    };
  }

  /**
   * Incremental change feed. Use the opaque `nextCursor` for polling. A cursor
   * from another epoch/library or ahead of current version requests a resync.
   * Question upserts/deletes carry identity metadata; graph events carry counts.
   */
  changes(options = {}) {
    this._assertOpen();
    const opts = assertOptions(options);
    if (opts.cursor !== undefined && opts.since !== undefined) {
      throw invalid('Pass either cursor or since, not both');
    }
    const libraryId = this.libraryId;
    const epoch = this.epoch;
    const latestVersion = this.version;
    const limit = normalizeLimit(opts.limit, 'limit', {
      defaultValue: CHANGES_DEFAULT_LIMIT, max: CHANGES_MAX_LIMIT,
    });
    let since;
    let resetReason = null;
    if (opts.cursor !== undefined && opts.cursor !== null) {
      const cursor = decodeCursor(opts.cursor);
      if (cursor.k !== 'changes') throw invalid('Cursor is not a changes cursor', 'INVALID_CURSOR');
      if (cursor.lib !== libraryId) {
        throw new LibraryError('CURSOR_LIBRARY_MISMATCH', 'Cursor belongs to a different library', {
          cursorLibraryId: cursor.lib, currentLibraryId: libraryId,
        });
      }
      if (!Number.isSafeInteger(cursor.seq) || cursor.seq < 0) {
        throw invalid('Changes cursor sequence is invalid', 'INVALID_CURSOR');
      }
      since = cursor.seq;
      if (cursor.epoch !== epoch) resetReason = 'epoch-changed';
      else if (since > latestVersion) resetReason = 'version-rollback';
    } else {
      since = opts.since === undefined ? 0 : opts.since;
      if (!Number.isSafeInteger(since) || since < 0) {
        throw invalid('since must be a non-negative safe integer');
      }
      if (since > latestVersion) resetReason = 'version-rollback';
    }
    if (resetReason) {
      return {
        libraryId,
        epoch,
        latestVersion,
        resetRequired: true,
        resetReason,
        changes: [],
        hasMore: false,
        nextSince: null,
        nextCursor: null,
      };
    }
    const rows = this._db.prepare(
      'SELECT version, entity, op, entity_id AS entityId, source, source_id AS sourceId, revision, ' +
      'content_hash AS contentHash, changed_at AS at, detail FROM change_log ' +
      'WHERE version > ? AND version <= ? ORDER BY version ASC LIMIT ?',
    ).all(since, latestVersion, limit + 1);
    const hasMore = rows.length > limit;
    const changes = rows.slice(0, limit).map(plainChange);
    const nextSince = hasMore
      ? changes[changes.length - 1].version
      : latestVersion;
    const nextCursor = encodeCursor({
      v: CURSOR_FORMAT_VERSION, k: 'changes', lib: libraryId, epoch, seq: nextSince,
    });
    return {
      libraryId,
      epoch,
      latestVersion,
      resetRequired: false,
      resetReason: null,
      changes,
      hasMore,
      nextSince,
      nextCursor,
    };
  }

  /** SQLite PRAGMA integrity_check; ["ok"] means pass. */
  integrityCheck() {
    this._assertOpen();
    return this._db.prepare('PRAGMA integrity_check').all().map((row) => Object.values(row)[0]);
  }

  stats() {
    this._assertOpen();
    const count = (sql) => Number(this._db.prepare(sql).get().n);
    let fileBytes = null;
    if (this._file !== ':memory:') {
      try { fileBytes = fs.statSync(this._file).size; } catch { fileBytes = null; }
    }
    return {
      libraryId: this.libraryId,
      epoch: this.epoch,
      version: this.version,
      schemaVersion: LIBRARY_SCHEMA_VERSION,
      questions: count('SELECT COUNT(*) AS n FROM questions'),
      ftsRows: count('SELECT COUNT(*) AS n FROM questions_fts'),
      edges: count('SELECT COUNT(*) AS n FROM edges'),
      changes: count('SELECT COUNT(*) AS n FROM change_log'),
      fileBytes,
      readOnly: this._readOnly,
      path: this._file,
    };
  }

  /** Create a self-contained SQLite backup. Target must not already exist. */
  async backup(targetPath) {
    return backupLibrary(this, targetPath);
  }

  _rotateEpochForRecovery() {
    this._assertWritable('_rotateEpochForRecovery');
    return this._transaction(() => {
      const nextEpoch = randomUUID();
      this._setEpochStmt.run(nextEpoch);
      return nextEpoch;
    });
  }

  close() {
    if (this._closed) return;
    this._db.close();
    this._closed = true;
  }
}

/**
 * Online, consistent backup via SQLite's backup API. The destination is made
 * standalone (DELETE journal), verified with integrity_check, and never overwritten.
 */
export async function backupLibrary(library, targetPath) {
  if (!(library instanceof Library)) throw invalid('library must be a Library instance');
  library._assertOpen();
  const target = fsPath(targetPath, 'targetPath');
  if (library.path !== ':memory:' && path.resolve(library.path) === target) {
    throw invalid('Backup target must differ from the active library path');
  }
  assertTargetFree(target);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    await sqliteBackup(library._db, target);
    makeStandaloneBackup(target);
    const info = inspectDatabase(target);
    if (info.libraryId !== library.libraryId || info.version !== library.version) {
      throw new LibraryError('BACKUP_MISMATCH', 'Backup metadata does not match the live library', {
        backup: info, live: { libraryId: library.libraryId, version: library.version },
      });
    }
    return {
      path: target,
      libraryId: info.libraryId,
      epoch: info.epoch,
      version: info.version,
      questions: info.questions,
      edges: info.edges,
      bytes: fs.statSync(target).size,
      integrity: info.integrity,
    };
  } catch (error) {
    cleanupFreshFile(target);
    if (error instanceof LibraryError) throw error;
    throw new LibraryError('BACKUP_FAILED', `Backup failed: ${error.message}`);
  }
}

/**
 * Restore a verified backup into a fresh target path, then rotate only the
 * recovery epoch. IDs, revisions and numeric version are preserved; all older
 * cursors become stale so incremental consumers cannot miss a rewritten history.
 * Existing targets are refused: the caller must quarantine a damaged file first.
 */
export async function restoreLibrary(backupPath, targetPath) {
  const source = fsPath(backupPath, 'backupPath');
  const target = fsPath(targetPath, 'targetPath');
  if (source === target) throw invalid('Restore target must differ from the backup path');
  let backupInfo;
  try {
    backupInfo = inspectDatabase(source);
  } catch (error) {
    if (error instanceof LibraryError) throw error;
    throw new LibraryError('BACKUP_INVALID', `Could not inspect backup: ${error.message}`);
  }
  assertTargetFree(target);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  let sourceDb;
  try {
    sourceDb = new DatabaseSync(source, { readOnly: true });
    await sqliteBackup(sourceDb, target);
  } catch (error) {
    cleanupFreshFile(target);
    throw new LibraryError('RESTORE_FAILED', `Restore failed: ${error.message}`);
  } finally {
    if (sourceDb) sourceDb.close();
  }

  let restored;
  try {
    const info = inspectDatabase(target);
    if (info.libraryId !== backupInfo.libraryId || info.version !== backupInfo.version) {
      throw new LibraryError('RESTORE_FAILED', 'Restored database does not match backup metadata');
    }
    restored = openLibrary(target);
    const previousEpoch = restored.epoch;
    restored._rotateEpochForRecovery();
    if (restored.epoch === previousEpoch) {
      throw new LibraryError('RESTORE_FAILED', 'Recovery epoch was not rotated');
    }
    return restored;
  } catch (error) {
    if (restored) restored.close();
    cleanupFreshFile(target);
    if (error instanceof LibraryError) throw error;
    throw new LibraryError('RESTORE_FAILED', `Restore failed: ${error.message}`);
  }
}
