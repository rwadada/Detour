import type { HistoryQuery } from '../../domain/dashboard/protocol';
import {
  collectNewestFirst,
  compareNewestFirst,
  pageNewestFirst,
  type ExchangeCursor,
} from '../../domain/exchange/exchangePage';
import { toExchangeSummary, type ExchangeSummary } from '../../domain/exchange/exchangeSummary';
import { compileFilterQuery, type FilterableExchange } from '../../domain/exchange/filterExpression';
import { exchangesToHar, type HarLog } from '../../domain/exchange/harExport';
import { createRedactedFilterView } from '../../domain/exchange/redactedView';
import { createFingerprint } from '../../domain/exchange/redaction';
import type { CapturedExchange, FocusState, InterceptState, WireExchange } from '../../domain/exchange/types';
import { toWireExchange } from '../../domain/exchange/wireExchange';
import { HttpError } from './controlHttpError';

/**
 * The control API's read side (issue #212's `GET /exchanges`, `GET /health`,
 * and what `detour mcp` added on top): finding exchanges in the live backlog
 * or the `--persist` history.
 *
 * `GET /exchanges` without any of the parameters added for `detour mcp`
 * (`q`, `fields`, `order`, `before`, `beforeId`, `source`, `until`, `match`) answers
 * exactly as it always has — oldest first, full exchanges, `{ exchanges }`
 * only — since test runners assert on that shape. `format=har` answers the
 * same selection as a HAR 1.2 document instead (see `exchangesBody`).
 */

/** The `--persist` history as the control API reads it — `HistoryStore` (see infra/persistence/historyStore.ts), narrowed. */
export interface HistoryReader {
  query(query: HistoryQuery): { items: CapturedExchange[]; hasMore: boolean };
  get(id: string): CapturedExchange | undefined;
}

/** What the read endpoints need from the running session. */
export interface ExchangeSources {
  /** The live backlog, oldest first. */
  exchanges(): CapturedExchange[];
  /** The `--persist` history, or `undefined` when the session has none. */
  history(): HistoryReader | undefined;
  /** How many exchanges the live backlog keeps before the oldest fall out. */
  backlogCapacity: number;
  intercept(): InterceptState;
  focus(): FocusState;
  version: string | undefined;
}

/** Largest page `order=newest` / `source=history` hands back. */
export const MAX_PAGE_LIMIT = 500;
const DEFAULT_PAGE_LIMIT = 50;
/** Most exchanges one newest-first page examines before it answers with what it has (and a cursor to carry on from). */
export const MAX_SCAN_PER_PAGE = 5000;
/** How many history rows are read from SQLite at a time while filling a page. */
const HISTORY_BATCH = 200;
/** A filter expression longer than this is not a search anyone typed. */
const MAX_QUERY_CHARS = 2000;
/**
 * What `match=redacted` matches against. Its markers never leave this process
 * — a search only says which exchanges matched — so its key needn't be the one
 * `detour mcp` shows markers under. One for the process, so a search re-run
 * over the live backlog reuses the bodies and headers it has redacted.
 */
const redactedView = createRedactedFilterView(createFingerprint());

/** `GET /health`: liveness plus what a reader of captured traffic needs to know about this session. */
export function healthBody(sources: ExchangeSources): Record<string, unknown> {
  const live = sources.exchanges();
  // The last in newest-first order: where a search that has run through the backlog carries on into the history.
  const oldest = live.reduce<CapturedExchange | undefined>(
    (last, e) => (last === undefined || compareNewestFirst(e, last) > 0 ? e : last),
    undefined,
  );
  return {
    ok: true,
    version: sources.version ?? null,
    intercept: sources.intercept(),
    focus: sources.focus(),
    persist: sources.history() !== undefined,
    backlog: {
      count: live.length,
      capacity: sources.backlogCapacity,
      oldestStartedAt: oldest?.startedAt ?? null,
      oldestId: oldest?.id ?? null,
    },
  };
}

function parseNumber(value: string | null, name: string): number | undefined {
  if (value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new HttpError(400, `\`${name}\` must be a number of milliseconds since the epoch`);
  return n;
}

function parseLimit(value: string | null): number | undefined {
  if (value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, '`limit` must be a positive integer');
  return n;
}

function oneOf<T extends string>(value: string | null, name: string, allowed: readonly T[]): T | undefined {
  if (value === null || value === '') return undefined;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new HttpError(400, `\`${name}\` must be one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

interface ListParams {
  /** `match=redacted` was asked for: the filters read the exchange as `detour mcp` shows it with redaction on (what is returned is not redacted). */
  redacted: boolean;
  predicate: (e: CapturedExchange) => boolean;
  since: number | undefined;
  limit: number | undefined;
  summary: boolean;
  newest: boolean;
  source: 'live' | 'history';
  before: ExchangeCursor | undefined;
  /** The original filters, also handed to SQLite so a history search doesn't read every row. */
  sql: Omit<HistoryQuery, 'limit' | 'before' | 'beforeId'>;
}

const isAscii = (text: string): boolean => /^[\x20-\x7e]*$/.test(text);

/** Whichever of two cursors comes later in newest-first order (the older position). */
function olderOf(a: ExchangeCursor, b: ExchangeCursor): ExchangeCursor {
  return compareNewestFirst(a, b) > 0 ? a : b;
}

function compileQuery(q: string | null): (e: FilterableExchange) => boolean {
  if (q === null || q.trim() === '') return () => true;
  if (q.length > MAX_QUERY_CHARS) throw new HttpError(400, `\`q\` is longer than ${MAX_QUERY_CHARS} characters`);
  return compileFilterQuery(q);
}

function parseCursor(query: URLSearchParams): ExchangeCursor | undefined {
  const before = parseNumber(query.get('before'), 'before');
  const beforeId = query.get('beforeId');
  if (beforeId !== null && before === undefined) throw new HttpError(400, '`beforeId` needs `before`');
  if (before === undefined) return undefined;
  // Without an id, "before" means strictly earlier — as historyStore.ts reads it — which an id below every real one gives.
  return { startedAt: before, id: beforeId ?? '' };
}

function parseListParams(query: URLSearchParams): ListParams {
  const since = parseNumber(query.get('since'), 'since');
  const until = parseNumber(query.get('until'), 'until');
  const urlContains = query.get('url')?.toLowerCase();
  const method = query.get('method')?.toUpperCase();
  const status = query.get('status');
  const matchesQuery = compileQuery(query.get('q'));
  const fields = oneOf(query.get('fields'), 'fields', ['summary', 'full'] as const);
  const source = oneOf(query.get('source'), 'source', ['live', 'history'] as const) ?? 'live';
  const order = oneOf(query.get('order'), 'order', ['oldest', 'newest'] as const);
  if (source === 'history' && order === 'oldest') throw new HttpError(400, '`source=history` is newest first only');
  const newest = order === 'newest' || source === 'history';
  const cursor = parseCursor(query);
  if (cursor && !newest) throw new HttpError(400, '`before` pages newest first: add `order=newest`');
  // Nothing after `until` can match, so a newest-first scan starts there rather than wading through newer rows.
  const untilCursor = until === undefined ? undefined : { startedAt: until + 1, id: '' };
  const before = cursor && untilCursor ? olderOf(cursor, untilCursor) : (cursor ?? untilCursor);
  const statusNumber = status !== null && /^\d{3}$/.test(status) ? Number(status) : undefined;
  // With `match=redacted`, text is matched only against what redaction leaves of it, so a search can't be used to
  // test guesses at a redacted secret (`body:"sk-a"`, `header:authorization=Bearer x`, a token in the query).
  const redacted = oneOf(query.get('match'), 'match', ['raw', 'redacted'] as const) === 'redacted';
  const textOf = (e: CapturedExchange): FilterableExchange => (redacted ? redactedView(e) : e);
  const readsText = urlContains !== undefined || (query.get('q') ?? '').trim() !== '';
  return {
    redacted,
    predicate: (e) => {
      if (
        (since !== undefined && e.startedAt < since) ||
        (until !== undefined && e.startedAt > until) ||
        (method !== undefined && e.method.toUpperCase() !== method) ||
        (status !== null && String(e.statusCode) !== status)
      ) {
        return false;
      }
      if (!readsText) return true;
      const text = textOf(e);
      return (urlContains === undefined || text.url.toLowerCase().includes(urlContains)) && matchesQuery(text);
    },
    since,
    limit: parseLimit(query.get('limit')),
    summary: fields === 'summary',
    newest,
    source,
    before,
    // Only what SQLite matches exactly as the predicate does: its LOWER() is ASCII-only, and `method` is compared
    // case-insensitively above — so a method, or a URL fragment with other characters, is left to the predicate.
    sql: {
      // (Nor, under `match=redacted`, a URL fragment: SQLite would match it against the URL as captured.)
      ...(urlContains !== undefined && isAscii(urlContains) && !redacted ? { urlContains } : {}),
      ...(statusNumber !== undefined ? { statusMin: statusNumber, statusMax: statusNumber } : {}),
    },
  };
}

function historyPage(history: HistoryReader, params: ListParams, limit: number) {
  return collectNewestFirst(
    (after) => {
      const { items, hasMore } = history.query({
        ...params.sql,
        limit: HISTORY_BATCH,
        ...(after ? { before: after.startedAt, beforeId: after.id } : {}),
      });
      return { items, more: hasMore };
    },
    { matches: params.predicate, limit, scanLimit: MAX_SCAN_PER_PAGE, before: params.before, since: params.since },
  );
}

/** `GET /exchanges` — the original oldest-first listing, or a newest-first page when asked for one. */
export function listExchanges(
  sources: ExchangeSources,
  query: URLSearchParams,
): { exchanges: Array<WireExchange | ExchangeSummary>; [key: string]: unknown } {
  const params = parseListParams(query);
  const shape = (e: CapturedExchange) => (params.summary ? toExchangeSummary(e) : toWireExchange(e));
  if (!params.newest) {
    let matched = sources.exchanges().filter(params.predicate);
    // The most recent `limit`, still oldest-first — what an assertion reads.
    if (params.limit !== undefined) matched = matched.slice(-params.limit);
    return { exchanges: matched.map(shape), ...(params.redacted ? { matched: 'redacted' } : {}) };
  }
  const limit = Math.min(params.limit ?? DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT);
  let page;
  if (params.source === 'history') {
    const history = sources.history();
    if (!history) throw new HttpError(409, 'This session keeps no history — start detour with --persist');
    page = historyPage(history, params, limit);
  } else {
    page = pageNewestFirst(sources.exchanges(), {
      matches: params.predicate,
      limit,
      scanLimit: MAX_SCAN_PER_PAGE,
      before: params.before,
      since: params.since,
    });
  }
  return {
    exchanges: page.items.map(shape),
    source: params.source,
    ...(params.redacted ? { matched: 'redacted' } : {}),
    hasMore: page.hasMore,
    ...(page.next ? { next: { before: page.next.startedAt, beforeId: page.next.id } } : {}),
  };
}

/**
 * `GET /exchanges?format=har`: whatever the other parameters select, as a HAR
 * 1.2 document — the same file the dashboard's Export menu writes (see
 * `harExport.ts`), so `q=` gives a script the filtered export the dashboard's
 * toolbar filter gives a person. Entries are oldest first, as HAR readers
 * expect, even for a newest-first page; a page's `source`/`hasMore`/`next`
 * (and `matched`) go in `log._detour`, HAR's convention for fields of its own.
 * Not redacted, like the JSON answer and the dashboard's export.
 */
export function listExchangesAsHar(
  sources: ExchangeSources,
  query: URLSearchParams,
): HarLog & { log: { _detour?: Record<string, unknown> } } {
  if (query.get('fields') === 'summary') {
    throw new HttpError(400, '`format=har` needs full exchanges: leave out `fields=summary`');
  }
  const { exchanges, ...page } = listExchanges(sources, query);
  // A newest-first page is reversed; the original listing is already oldest first, in backlog order.
  const wire = exchanges as WireExchange[];
  const oldestFirst = 'hasMore' in page ? [...wire].reverse() : wire;
  const har = exchangesToHar(oldestFirst, {
    creator: { name: 'Detour', version: sources.version ?? 'unknown' },
    // `Buffer` decodes base64 far faster than `atob`, and this runs in the proxy's own process.
    base64ToBytes: (base64) => Buffer.from(base64, 'base64'),
  });
  return Object.keys(page).length > 0 ? { log: { ...har.log, _detour: page } } : har;
}

/** `GET /exchanges` in the asked-for `format`: `json` (the default) or `har`. */
export function exchangesBody(sources: ExchangeSources, query: URLSearchParams): unknown {
  const format = oneOf(query.get('format'), 'format', ['json', 'har'] as const) ?? 'json';
  return format === 'har' ? listExchangesAsHar(sources, query) : listExchanges(sources, query);
}

/** `GET /exchanges/:id` — from the live backlog, or else the history. */
export function getExchange(
  sources: ExchangeSources,
  id: string,
): { exchange: WireExchange; source: 'live' | 'history' } {
  const live = sources.exchanges().find((e) => e.id === id);
  if (live) return { exchange: toWireExchange(live), source: 'live' };
  const stored = sources.history()?.get(id);
  if (stored) return { exchange: toWireExchange(stored), source: 'history' };
  throw new HttpError(
    404,
    `No exchange with id "${id}" in the live backlog${sources.history() ? ' or the history' : ''}`,
  );
}
