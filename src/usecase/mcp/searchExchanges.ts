import { compareNewestFirst } from '../../domain/exchange/exchangePage';
import type { ExchangeSummary } from '../../domain/exchange/exchangeSummary';
import type { ControlApi, ExchangeSearch, ExchangeSource, SessionHealth } from './controlApi';
import { viewUrl, type ViewOptions } from './exchangeView';

/**
 * `search_exchanges`: one newest-first page of summaries, from the live
 * backlog, the `--persist` history, or (`auto`, the default) the live
 * backlog first and then — when the session keeps history — on into it, so
 * a search doesn't stop dead at the 500 newest exchanges.
 */

export interface SearchInput {
  query?: string;
  since?: number;
  until?: number;
  source?: ExchangeSource | 'auto';
  limit?: number;
  cursor?: string;
}

export interface SearchResult {
  items: ExchangeSummary[];
  /** Pass back as `cursor` for the next (older) page; absent on the last one. */
  nextCursor?: string;
  /** Where this page's items came from. */
  source: ExchangeSource | 'live+history';
  /** Searching only the live backlog: the oldest exchange it still holds — anything older is gone. */
  oldestAvailable?: number | null;
}

export const DEFAULT_SEARCH_LIMIT = 20;
export const MAX_SEARCH_LIMIT = 100;

interface Cursor {
  source: ExchangeSource;
  before: number;
  beforeId: string;
}

export class InvalidCursorError extends Error {
  override readonly name = 'InvalidCursorError';
  constructor() {
    super(
      '`cursor` is not one this server handed out for this `source` — pass `nextCursor` from the previous page unchanged, with the same `source`',
    );
  }
}

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify([cursor.source, cursor.before, cursor.beforeId]), 'utf8').toString('base64url');
}

export function decodeCursor(text: string): Cursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidCursorError();
  }
  if (
    !Array.isArray(parsed) ||
    parsed.length !== 3 ||
    (parsed[0] !== 'live' && parsed[0] !== 'history') ||
    typeof parsed[1] !== 'number' ||
    !Number.isFinite(parsed[1]) ||
    typeof parsed[2] !== 'string'
  ) {
    throw new InvalidCursorError();
  }
  return { source: parsed[0], before: parsed[1], beforeId: parsed[2] };
}

export class UnredactedSearchError extends Error {
  override readonly name = 'UnredactedSearchError';
  constructor() {
    super(
      'The running Detour session matched the search against unredacted traffic (it predates `match=redacted`), so its results are not returned — update Detour and restart it, or start detour mcp with --no-redact',
    );
  }
}

async function page(api: ControlApi, search: ExchangeSearch) {
  const { source } = search;
  const result = await api.searchExchanges(search);
  // A session that ignores `match=redacted` matched raw text, and which exchanges matched would give secrets away.
  if (search.redacted && result.match !== 'redacted') throw new UnredactedSearchError();
  const next = result.next
    ? encodeCursor({ source, before: result.next.before, beforeId: result.next.beforeId })
    : undefined;
  return { items: result.exchanges, next };
}

type Position = { startedAt: number; id: string };

/**
 * Where the history picks up once the live backlog has nothing older: after
 * whichever comes last of the caller's cursor, the last live exchange this
 * page returned and the backlog's oldest exchange. That neither repeats what
 * the caller has seen (a cursor whose spot has since left the backlog) nor
 * skips anything that left the backlog before this page was read.
 */
function historyStart(health: SessionHealth, positions: Array<Position | undefined>): Position | undefined {
  const { oldestStartedAt, oldestId } = health.backlog;
  const oldest =
    oldestStartedAt === null || oldestId === null ? undefined : { startedAt: oldestStartedAt, id: oldestId };
  return [...positions, oldest].reduce<Position | undefined>(
    (last, p) => (p === undefined || (last !== undefined && compareNewestFirst(last, p) > 0) ? last : p),
    undefined,
  );
}

export async function searchExchanges(
  api: ControlApi,
  input: SearchInput,
  options: ViewOptions,
): Promise<SearchResult> {
  const limit = Math.min(input.limit ?? DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT);
  const cursor = input.cursor !== undefined ? decodeCursor(input.cursor) : undefined;
  const search: Omit<ExchangeSearch, 'source' | 'limit' | 'before'> = {
    ...(input.query !== undefined ? { q: input.query } : {}),
    ...(input.since !== undefined ? { since: input.since } : {}),
    ...(input.until !== undefined ? { until: input.until } : {}),
    ...(options.redact ? { redacted: true } : {}),
  };
  const redactUrls = (items: ExchangeSummary[]) => items.map((s) => ({ ...s, url: viewUrl(s.url, options) }));
  const requested = input.source ?? 'auto';
  const at = (source: ExchangeSource, pageLimit: number, before: ExchangeSearch['before']): ExchangeSearch => ({
    ...search,
    source,
    limit: pageLimit,
    ...(before ? { before } : {}),
  });
  const cursorAt = cursor ? { startedAt: cursor.before, id: cursor.beforeId } : undefined;

  // A cursor carries on the source it came from; asking for the other one with it would quietly read the wrong place.
  if (cursor && requested !== 'auto' && cursor.source !== requested) throw new InvalidCursorError();
  if (requested === 'history' || cursor?.source === 'history') {
    const result = await page(api, at('history', limit, cursorAt));
    return { items: redactUrls(result.items), ...(result.next ? { nextCursor: result.next } : {}), source: 'history' };
  }

  const live = await page(api, at('live', limit, cursorAt));
  // Read after the live page, so nothing evicted in between falls into a gap before `historyStart`.
  const health = await api.health();
  if (requested === 'live' || !health.persist) {
    return {
      items: redactUrls(live.items),
      ...(live.next ? { nextCursor: live.next } : {}),
      source: 'live',
      oldestAvailable: health.backlog.oldestStartedAt,
    };
  }
  if (live.next) return { items: redactUrls(live.items), nextCursor: live.next, source: 'live' };

  // `auto` with history kept: the live backlog is used up, so carry on into the history.
  const lastReturned = live.items.at(-1);
  const start = historyStart(health, [
    cursorAt,
    lastReturned && { startedAt: lastReturned.startedAt, id: lastReturned.id },
  ]);
  const remaining = limit - live.items.length;
  if (remaining === 0) {
    // A full page that ends exactly where the backlog does: the history goes on from there.
    const nextCursor = encodeCursor({ source: 'history', before: start!.startedAt, beforeId: start!.id });
    return { items: redactUrls(live.items), nextCursor, source: 'live' };
  }
  const older = await page(api, at('history', remaining, start));
  return {
    items: redactUrls([...live.items, ...older.items]),
    ...(older.next ? { nextCursor: older.next } : {}),
    source: live.items.length === 0 ? 'history' : 'live+history',
  };
}
