/**
 * Newest-first paging over captured exchanges, shared by the control API's
 * live backlog and its `--persist` history so both page the same way (and
 * `detour mcp` can carry on from one into the other).
 *
 * The order is `startedAt` descending, then `id` descending — the same as
 * `historyStore.ts`'s `ORDER BY started_at DESC, id DESC` — and a cursor is
 * the (`startedAt`, `id`) pair of the last exchange *looked at*, not the last
 * one returned: with a filter applied after the fact, the next page has to
 * resume after everything this one already ruled out, or a page whose
 * matches are rare would rescan the same rows forever.
 */

/** Where a page stopped: the `startedAt`/`id` of the last exchange it examined. The next page starts strictly after it. */
export interface ExchangeCursor {
  startedAt: number;
  id: string;
}

interface Pageable {
  startedAt: number;
  id: string;
}

export interface ExchangePage<T> {
  items: T[];
  /** Whether anything older than `next` is left to look at. */
  hasMore: boolean;
  /** Present exactly when `hasMore` is. */
  next?: ExchangeCursor;
}

/** One batch of candidates, newest first; `more` says whether asking again (after the last of them) can find anything. */
export interface ExchangeBatch<T> {
  items: readonly T[];
  more: boolean;
}

export interface CollectOptions<T> {
  /** Which candidates make it into the page. */
  matches: (item: T) => boolean;
  /** Stop once this many matched. */
  limit: number;
  /** Stop once this many were examined, matched or not, so one call's work stays bounded. */
  scanLimit: number;
  /** Start strictly after this cursor (the previous page's `next`); from the newest when absent. */
  before?: ExchangeCursor;
  /** Candidates are newest first, so the first one started before this ends the search. */
  since?: number;
}

/** Negative when `a` comes first in newest-first order (it started later, or at the same time with a larger id). */
export function compareNewestFirst(a: Pageable, b: Pageable): number {
  if (a.startedAt !== b.startedAt) return b.startedAt - a.startedAt;
  if (a.id === b.id) return 0;
  return a.id < b.id ? 1 : -1;
}

/** Whether `item` comes strictly after `cursor` in newest-first order. */
export function isAfterCursor(item: Pageable, cursor: ExchangeCursor): boolean {
  return compareNewestFirst(item, cursor) > 0;
}

const cursorOf = (item: Pageable): ExchangeCursor => ({ startedAt: item.startedAt, id: item.id });

/**
 * Pulls batches from `nextBatch` (asked each time with the cursor of the
 * last candidate seen, or `options.before` at first) and gathers matches
 * until the page is full, the scan budget is spent or the candidates run out.
 */
export function collectNewestFirst<T extends Pageable>(
  nextBatch: (after: ExchangeCursor | undefined) => ExchangeBatch<T>,
  options: CollectOptions<T>,
): ExchangePage<T> {
  const items: T[] = [];
  let cursor = options.before;
  let scanned = 0;
  for (;;) {
    const batch = nextBatch(cursor);
    for (let i = 0; i < batch.items.length; i++) {
      const item = batch.items[i]!;
      if (options.since !== undefined && item.startedAt < options.since) return { items, hasMore: false };
      scanned++;
      cursor = cursorOf(item);
      if (options.matches(item)) items.push(item);
      if (items.length >= options.limit || scanned >= options.scanLimit) {
        const following = batch.items[i + 1];
        const hasMore =
          following === undefined ? batch.more : options.since === undefined || following.startedAt >= options.since;
        return hasMore ? { items, hasMore, next: cursor } : { items, hasMore };
      }
    }
    if (!batch.more || batch.items.length === 0) return { items, hasMore: false };
  }
}

/** `collectNewestFirst` over an in-memory list in any order (the live backlog is oldest first). */
export function pageNewestFirst<T extends Pageable>(all: readonly T[], options: CollectOptions<T>): ExchangePage<T> {
  return collectNewestFirst(
    (after) => ({
      items: [...all].sort(compareNewestFirst).filter((item) => after === undefined || isAfterCursor(item, after)),
      more: false,
    }),
    options,
  );
}
