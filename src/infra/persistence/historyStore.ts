import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import type { HistoryQuery } from '../../domain/dashboard/protocol';
import type { CapturedExchange, WireExchange } from '../../domain/exchange/types';
import { fromWireExchange, toWireExchange } from '../../domain/exchange/wireExchange';
import { createOwnerOnlyFile, OWNER_ONLY_DIR_MODE, tightenIfOwned } from '../fs/ownerOnly';

export interface HistoryQueryResult {
  items: CapturedExchange[];
  hasMore: boolean;
}

/**
 * Optional SQLite-backed persistence for finished exchanges (issue #144),
 * opt-in via `detour start --persist`. Exists entirely to answer
 * `queryHistory` requests for traffic that's already fallen out of the
 * live dashboard's in-memory backlog (`DEFAULT_BACKLOG_SIZE`, 500 items) —
 * the live backlog, its item cap, and the 256KB per-body capture cap
 * (`MAX_CAPTURED_BODY_BYTES`) are all unchanged by this; a persisted
 * exchange is stored exactly as captured, truncated body and all.
 */
export interface HistoryStore {
  /** Upserts a finished exchange — called once per `response`/proxy-error event, same trigger as the CLI's own dump/log output. */
  record(exchange: Readonly<CapturedExchange>): void;
  /** Returns one page of persisted exchanges matching `query`, newest-first. */
  query(query: HistoryQuery): HistoryQueryResult;
  /** The persisted exchange with this `id`, or `undefined` when there is none (the control API's `GET /exchanges/:id`, once it has fallen out of the live backlog). */
  get(id: string): CapturedExchange | undefined;
  close(): void;
}

/**
 * Whether this Node runtime has `node:sqlite` (stable since Node 22.5,
 * always present from Node 24 on) — `--persist` requires it since this
 * feature intentionally adds no new npm dependency: a native SQLite binding
 * (e.g. `better-sqlite3`) would mean prebuilt binaries per platform for
 * every distribution channel this project ships through (`npm install`,
 * the single-file release tarball, Homebrew) — real cost for a feature
 * that's opt-in and off by default. `require('node:sqlite')` fresh each
 * call rather than caching a module-level constant: cheap (Node caches the
 * module internally), and avoids this file itself throwing at import time
 * on an older runtime that never uses `--persist` at all.
 */
export function isHistoryPersistenceSupported(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- see openHistoryStore's identical comment on why this must be a runtime require, not a static import.
    require('node:sqlite');
    return true;
  } catch {
    return false;
  }
}

/** Hard ceiling on `HistoryQuery.limit`, independent of whatever the client asks for — the dashboard's own UI only ever requests `PAGE_SIZE` (100) at a time. */
const MAX_QUERY_LIMIT = 1000;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS exchanges (
    id TEXT PRIMARY KEY,
    started_at INTEGER NOT NULL,
    method TEXT NOT NULL,
    host TEXT NOT NULL,
    url TEXT NOT NULL,
    status_code INTEGER,
    data TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS exchanges_started_at ON exchanges (started_at);
  CREATE INDEX IF NOT EXISTS exchanges_host ON exchanges (host);
`;

/** Builds a query's `WHERE` clause + matching parameter list from `HistoryQuery` — every clause parameterized, never string-interpolated, since `urlContains`/`host`/`method` all ultimately trace back to captured network traffic (attacker-influenced input). */
function buildWhereClause(query: HistoryQuery): { sql: string; params: (string | number)[] } {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (query.before !== undefined) {
    // `started_at < ?` alone would silently drop rows: `started_at` is
    // ms-resolution `Date.now()`, so two exchanges captured in the same
    // millisecond (routine under load) are common, and if only some of a
    // tied group fit in the previous page, a plain `<` cursor would skip
    // the rest of that group forever rather than surfacing them on this
    // page. `id` (the table's own primary key, unique per exchange) breaks
    // the tie the same way `ORDER BY started_at DESC, id DESC` below does.
    if (query.beforeId !== undefined) {
      clauses.push('(started_at < ? OR (started_at = ? AND id < ?))');
      params.push(query.before, query.before, query.beforeId);
    } else {
      clauses.push('started_at < ?');
      params.push(query.before);
    }
  }
  if (query.method !== undefined) {
    clauses.push('method = ?');
    params.push(query.method);
  }
  if (query.host !== undefined) {
    clauses.push('host = ?');
    params.push(query.host);
  }
  if (query.urlContains !== undefined) {
    // `HistoryQuery.urlContains` is documented as case-insensitive. Plain
    // `LIKE` happens to already default to ASCII case-insensitive in
    // SQLite, but only as long as nothing has ever toggled the
    // `case_sensitive_like` pragma on this connection — wrapping both sides
    // in `LOWER(...)` makes the match correct on its own terms rather than
    // relying on that default staying in effect.
    clauses.push("LOWER(url) LIKE LOWER(?) ESCAPE '\\'");
    // Escapes SQL LIKE's own wildcards (`%`/`_`) in the *user's* substring so
    // e.g. searching for a literal "50%" doesn't act as a wildcard match.
    const escaped = query.urlContains.replace(/[\\%_]/g, (m) => `\\${m}`);
    params.push(`%${escaped}%`);
  }
  if (query.statusMin !== undefined) {
    clauses.push('status_code >= ?');
    params.push(query.statusMin);
  }
  if (query.statusMax !== undefined) {
    clauses.push('status_code <= ?');
    params.push(query.statusMax);
  }

  return { sql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

const SQLITE_SIDECAR_SUFFIXES = ['-journal', '-wal', '-shm'] as const;

/**
 * The filesystem path SQLite will use for `dbPath`, or `undefined` for an
 * in-memory database. node:sqlite resolves a `file:` URI itself (SQLite URI
 * filenames: `file:rel.db`, `file:///abs.db`, optional `?query`), so the
 * owner-only handling below resolves it the same way rather than skipping
 * it. A URI it can't make sense of is left to SQLite (and its own error).
 */
function historyDbFilePath(dbPath: string): string | undefined {
  if (dbPath === ':memory:') return undefined;
  if (!dbPath.startsWith('file:')) return dbPath;
  const queryStart = dbPath.indexOf('?');
  const query = queryStart === -1 ? '' : dbPath.slice(queryStart + 1);
  if (/(?:^|&)mode=memory(?:&|$)/.test(query)) return undefined;
  const rest = dbPath.slice('file:'.length, queryStart === -1 ? undefined : queryStart);
  if (rest === ':memory:' || rest === '') return undefined;
  try {
    return rest.startsWith('//') ? fileURLToPath(`file:${rest}`) : decodeURIComponent(rest);
  } catch {
    return undefined;
  }
}

/**
 * The database holds decrypted traffic (headers and bodies), so it gets the
 * same owner-only treatment as the CA key and the dashboard token (issue
 * #303) instead of whatever the umask gives `new DatabaseSync` (often 0644).
 * A new database file is created empty and 0600 before SQLite opens it. An
 * existing one this user owns is tightened, along with any leftover
 * journal/WAL/SHM sidecars, before SQLite opens (and possibly replays)
 * them; SQLite creates new sidecars with the database file's own mode.
 * Directories this creates are 0700; an existing directory the user pointed
 * `--persist <path>` into is left alone — it isn't ours to chmod (it may be a
 * shared directory), and the file inside is 0600 anyway.
 */
function restrictHistoryFilesToOwner(dbPath: string): void {
  const filePath = historyDbFilePath(dbPath);
  if (filePath === undefined) return;
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: OWNER_ONLY_DIR_MODE });
  if (createOwnerOnlyFile(filePath)) return;
  for (const existing of [filePath, ...SQLITE_SIDECAR_SUFFIXES.map((suffix) => `${filePath}${suffix}`)]) {
    tightenIfOwned(existing, 'file');
  }
}

/**
 * Opens (creating if necessary, including parent directories) a SQLite
 * database at `dbPath` for `--persist`. Throws if `node:sqlite` isn't
 * available on this runtime (see `isHistoryPersistenceSupported`) — the
 * caller (cli.ts) is expected to check that first and fail startup with a
 * clear message rather than let this throw a raw `node:sqlite` import error.
 */
export function openHistoryStore(dbPath: string): HistoryStore {
  // Despite the type-only import above (erased at compile time), the actual
  // binding has to be loaded at runtime via `require` — a static `import`
  // would make *loading this module* fail outright on a runtime without
  // `node:sqlite`, defeating `isHistoryPersistenceSupported`'s whole point
  // of letting the rest of the CLI keep working without `--persist`.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');

  restrictHistoryFilesToOwner(dbPath);
  const db: DatabaseSyncType = new DatabaseSync(dbPath);
  db.exec(SCHEMA);

  const upsert = db.prepare(
    'INSERT OR REPLACE INTO exchanges (id, started_at, method, host, url, status_code, data) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );

  return {
    record(exchange) {
      // Persisted as a `WireExchange` (base64 body text), not the in-memory
      // `Buffer`-based `CapturedExchange` directly — `JSON.stringify` on a
      // `Buffer` serializes it as `{"type":"Buffer","data":[...]}`, not
      // base64, which would both bloat the row and break `query()`'s read
      // path below. This also keeps the on-disk format unchanged from
      // before issue #165's Proposal B, so an existing `--persist` database
      // needs no migration.
      upsert.run(
        exchange.id,
        exchange.startedAt,
        exchange.method,
        exchange.host,
        exchange.url,
        exchange.statusCode ?? null,
        JSON.stringify(toWireExchange(exchange)),
      );
    },

    query(query) {
      const { sql: where, params } = buildWhereClause(query);
      // Clamped server-side rather than trusting the client's `limit`
      // verbatim — the dashboard's own UI only ever asks for `PAGE_SIZE`,
      // but a misbehaving or malicious client could request an
      // unreasonably large page and force this query (and the resulting
      // JSON payload) to scale with it.
      const limit = Math.min(Math.max(1, Math.trunc(query.limit) || 1), MAX_QUERY_LIMIT);
      // Fetches one extra row purely to answer `hasMore` without a second
      // COUNT(*) query — sliced back off below before returning.
      const rows = db
        .prepare(`SELECT data FROM exchanges ${where} ORDER BY started_at DESC, id DESC LIMIT ?`)
        .all(...params, limit + 1) as Array<{ data: string }>;
      const hasMore = rows.length > limit;
      // The row's JSON text is a `WireExchange` (base64 body text) — decoded
      // back to a real `CapturedExchange` (Buffer bodies) here so callers
      // get the same shape they'd get from the live in-memory backlog.
      const items = rows.slice(0, limit).map((row) => fromWireExchange(JSON.parse(row.data) as WireExchange));
      return { items, hasMore };
    },

    get(id) {
      const row = db.prepare('SELECT data FROM exchanges WHERE id = ?').get(id) as { data: string } | undefined;
      return row ? fromWireExchange(JSON.parse(row.data) as WireExchange) : undefined;
    },

    close() {
      db.close();
    },
  };
}
