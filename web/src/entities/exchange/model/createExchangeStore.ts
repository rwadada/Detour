import { create } from 'zustand';
import { RingBuffer } from '@/shared/lib/ringBuffer';
import type { CapturedExchange, DashboardConnection, ExchangeResponsePatch } from '@/shared/api';
import { compileFilterQuery } from '@detour/domain/exchange/filterExpression';

/** Bounds memory by count alone — see `MAX_CAPTURE_MEMORY_BYTES` below for the byte cap that actually matters once bodies aren't trivial (issue #165): 5000 exchanges each carrying a couple of base64'd 256 KB bodies would be well over a gigabyte before this count is ever reached. */
const MAX_EXCHANGES = 5000;

/**
 * Caps this store's *total* captured-body memory (issue #165), independent
 * of `MAX_EXCHANGES`'s count cap — mirrors the backend backlog's own
 * `--max-capture-memory` default (`dashboardServer.ts`'s
 * `capturedExchangeByteSize`/`DashboardServerOptions.maxCaptureMemoryBytes`)
 * so a session that would already be evicted server-side doesn't keep
 * piling up in this tab's own memory regardless.
 */
const MAX_CAPTURE_MEMORY_BYTES = 64 * 1024 * 1024;

/** Mirrors the backend's own `capturedExchangeByteSize` (`dashboardServer.ts`) — see its doc comment for why only the bodies are counted. */
function capturedExchangeByteSize(exchange: CapturedExchange): number {
  return (exchange.requestBody?.length ?? 0) + (exchange.responseBody?.length ?? 0);
}

export interface Filters {
  /** 'ALL' or an exact HTTP method. */
  method: string;
  /** 'ALL', 'pending', or a status class: '2xx' | '3xx' | '4xx' | '5xx'. */
  status: string;
  /** Case-insensitive substring match against the exchange URL. */
  query: string;
}

export const DEFAULT_FILTERS: Filters = { method: 'ALL', status: 'ALL', query: '' };

export interface ExchangeState {
  exchanges: CapturedExchange[];
  selectedId: string | null;
  filters: Filters;
  /** 'imported' while the LogViewer (issue #19) is showing a loaded HAR/JSON file instead of live traffic; 'history' while the History feature (issue #144) is showing a `--persist` query's results. */
  source: 'live' | 'imported' | 'history';
  /** The imported file's name, for display in the "viewing a saved log" banner. Null outside imported mode. */
  importedFileName: string | null;
  /** Ids marked for Compare (issue #19), oldest first, capped at 2 — toggling a 3rd id drops the oldest. */
  compareIds: string[];
  /**
   * True while the toolbar's Pause/Tail control (issue #24) has frozen the
   * log table's view — traffic keeps being captured into the buffer
   * underneath exactly as always (so nothing is lost, and Live/Paused/
   * Compare/breakpoints keep working), only the `exchanges` snapshot stops
   * advancing until `togglePause` resumes it.
   */
  paused: boolean;
  select: (id: string | null) => void;
  setFilters: (patch: Partial<Filters>) => void;
  /** Adds/removes `id` from the compare set. */
  toggleCompare: (id: string) => void;
  /** Empties the compare set. */
  clearCompare: () => void;
  /** Empties the log table. Selection is cleared too; other entities/features (e.g. a still-paused breakpoint) are untouched — they reflect state that's still genuinely true server-side. */
  clear: () => void;
  /** Freezes/unfreezes the live view (issue #24's Pause/Tail toolbar control). Unfreezing immediately catches `exchanges` up to whatever accumulated in the buffer while paused, rather than waiting for the next incoming message. */
  togglePause: () => void;
  /**
   * Switches the log table into "imported" mode, showing `exchanges` from a
   * loaded HAR/JSON file instead of live traffic (issue #19's LogViewer —
   * viewing a saved log without a running proxy). Live traffic keeps being
   * captured in the background so `exitImport` can return to it unchanged.
   */
  importExchanges: (exchanges: CapturedExchange[], fileName: string) => void;
  /**
   * Switches the log table into "history" mode (issue #144), showing
   * `exchanges` from a `--persist` history query instead of live traffic —
   * otherwise identical to `importExchanges`, sharing the same "live
   * traffic keeps being captured underneath" and `exitImport` return path.
   * A separate method (rather than a `source` parameter on `importExchanges`
   * itself) since the two need different companion state (`importedFileName`
   * vs. the History feature's own filters/pagination, owned entirely by its
   * own store).
   */
  importHistory: (exchanges: CapturedExchange[]) => void;
  /** Leaves imported/history mode, restoring whatever live traffic accumulated in the background while it was active. */
  exitImport: () => void;
}

/**
 * Builds the exchange entity's store: the captured HTTP(S) traffic list,
 * selection, and filtering. Subscribes to the given `DashboardConnection`
 * for `backlog`/`request`/`response`/`breakpoint` messages (the last one
 * only for the transient exchange snapshot it carries — see
 * `features/breakpoint-resume` for the pause/resume payload itself).
 *
 * `connection` is a required parameter (no default) precisely so importing
 * this module never has the side effect of opening a real WebSocket — see
 * `entities/exchange/index.ts`, which wires the app's real singleton.
 */
export function createExchangeStore(connection: DashboardConnection) {
  // Scoped per store instance (not module-level) so independent instances —
  // e.g. one per test — never share state.
  const buffer = new RingBuffer<CapturedExchange>(MAX_EXCHANGES, (item) => item.id, {
    maxTotalBytes: MAX_CAPTURE_MEMORY_BYTES,
    sizeOf: capturedExchangeByteSize,
  });
  // A `request`/`breakpoint` message always carries a full `CapturedExchange`;
  // a `response` message carries only the diff (issue #165's Proposal C —
  // see `ExchangeResponsePatch`'s own doc comment) and needs merging onto
  // whatever's already on record for that id before it can be upserted as
  // one. Tagged rather than pre-merged at receipt time so `flush` below can
  // resolve each patch against `buffer`'s state *as of its own turn* in this
  // batch — a `request` and its `response` both landing in the same
  // unflushed animation frame (a fast mock/local response easily beats 16ms)
  // must still merge onto the just-arrived request, not a stale or missing
  // prior entry.
  type PendingUpdate = { kind: 'full'; exchange: CapturedExchange } | { kind: 'patch'; patch: ExchangeResponsePatch };
  let pendingUpserts: PendingUpdate[] = [];
  let flushHandle: number | undefined;
  // Non-null while in imported mode: the live buffer above keeps being
  // updated by WS traffic underneath, but `exchanges` shows this snapshot
  // instead until `exitImport` swaps back to `buffer.toArray()`.
  let importedExchanges: CapturedExchange[] | null = null;
  // Mirrors `importedExchanges`'s "freeze the view, keep buffering
  // underneath" pattern for Pause/Tail (issue #24) — a second, independent
  // reason `exchanges` might stop tracking `buffer` (a user can pause a
  // live view; imported mode is a different frozen view entirely, so the
  // two flags are orthogonal rather than one implying the other).
  let paused = false;

  return create<ExchangeState>((set, get) => {
    // Incoming WS messages can arrive far faster than React should re-render
    // (a busy proxy can easily push hundreds of exchanges/sec). Rather than
    // calling `set()` per message, updates are queued here and flushed at
    // most once per animation frame.
    const flush = () => {
      flushHandle = undefined;
      if (pendingUpserts.length === 0) return;
      for (const update of pendingUpserts) {
        if (update.kind === 'full') buffer.upsert(update.exchange);
        else buffer.upsert(mergeResponsePatch(buffer.get(update.patch.id), update.patch));
      }
      pendingUpserts = [];
      if (importedExchanges === null && !paused) set({ exchanges: buffer.toArray() });
    };

    const scheduleFlush = () => {
      if (flushHandle === undefined) flushHandle = requestAnimationFrame(flush);
    };

    connection.onMessage((message) => {
      switch (message.type) {
        case 'backlog':
          buffer.clear();
          for (const item of message.items) buffer.upsert(item);
          pendingUpserts = [];
          if (importedExchanges === null && !paused) set({ exchanges: buffer.toArray() });
          return;
        case 'request':
        case 'breakpoint':
          pendingUpserts.push({ kind: 'full', exchange: message.exchange });
          scheduleFlush();
          return;
        case 'response':
          pendingUpserts.push({ kind: 'patch', patch: message.exchange });
          scheduleFlush();
          return;
        default:
          return;
      }
    });

    return {
      exchanges: [],
      selectedId: null,
      filters: DEFAULT_FILTERS,
      source: 'live',
      importedFileName: null,
      compareIds: [],
      paused: false,
      select: (id) => set({ selectedId: id }),
      setFilters: (patch) => set((state) => ({ filters: { ...state.filters, ...patch } })),
      toggleCompare: (id) => set((state) => ({ compareIds: nextCompareIds(state.compareIds, id) })),
      clearCompare: () => set({ compareIds: [] }),
      clear: () => {
        buffer.clear();
        pendingUpserts = [];
        importedExchanges = null;
        set({ exchanges: [], selectedId: null, source: 'live', importedFileName: null, compareIds: [] });
      },
      togglePause: () =>
        set((state) => {
          paused = !state.paused;
          // Resuming: catch the frozen view up to whatever the buffer
          // accumulated while paused, immediately rather than waiting for
          // the next incoming message (which may be seconds away on quiet
          // traffic).
          return paused || importedExchanges !== null ? { paused } : { paused, exchanges: buffer.toArray() };
        }),
      importExchanges: (exchanges, fileName) => {
        importedExchanges = exchanges;
        set({ exchanges, selectedId: null, source: 'imported', importedFileName: fileName });
      },
      importHistory: (exchanges) => {
        importedExchanges = exchanges;
        // Unlike `importExchanges` (one static HAR file, never re-imported
        // while its viewer stays open), `HistoryControl` re-calls this on
        // every incoming page — including `HistoryBanner`'s "Load more",
        // which only appends to what's already showing. Unconditionally
        // resetting `selectedId` here would clear the user's selection on
        // every such append even though the selected exchange is still
        // right there in the (now longer) list; only actually clear it when
        // it isn't (e.g. a fresh search replacing the results outright).
        const currentSelectedId = get().selectedId;
        const stillSelected = currentSelectedId !== null && exchanges.some((e) => e.id === currentSelectedId);
        set({
          exchanges,
          selectedId: stillSelected ? currentSelectedId : null,
          source: 'history',
          importedFileName: null,
        });
      },
      exitImport: () => {
        importedExchanges = null;
        set({ exchanges: buffer.toArray(), selectedId: null, source: 'live', importedFileName: null });
      },
    };
  });
}

/**
 * Merges a `response` patch (issue #165's Proposal C — see
 * `ExchangeResponsePatch`'s own doc comment) onto the exchange already held
 * for that id. Falls back to an empty `requestHeaders` (and no
 * `requestBody`) rather than producing an exchange missing a required
 * field if, somehow, no earlier `request` is on record for this id (e.g. a
 * `request` message this tab never actually received) — every
 * response-side field the patch itself carries still renders correctly
 * either way; this only degrades the request-side half nothing here ever
 * saw in the first place.
 */
function mergeResponsePatch(existing: CapturedExchange | undefined, patch: ExchangeResponsePatch): CapturedExchange {
  return existing ? { ...existing, ...patch } : { ...patch, requestHeaders: {} };
}

/** Toggles `id` in/out of a compare set, capping it at 2 by dropping the oldest entry. */
function nextCompareIds(current: string[], id: string): string[] {
  if (current.includes(id)) return current.filter((x) => x !== id);
  const next = [...current, id];
  return next.length > 2 ? next.slice(next.length - 2) : next;
}

// A closed passthrough tunnel never has (and never will have) a
// `statusCode` — it's not "pending" a response that just hasn't arrived
// yet, there was never an HTTP response to have one in the first place.
// Naively falling through to the `undefined` branch below would leave it
// permanently misclassified as `'pending'`, matching that filter forever.
// There's no real HTTP status class for it either, so this is deliberately
// not one of `Toolbar`'s selectable `STATUS_CLASSES` — it only ever shows
// under `filters.status === 'ALL'`, same as before this distinction existed
// for every other exchange kind.
function statusClass(exchange: CapturedExchange): string {
  if (isPassthroughDone(exchange)) return 'passthrough';
  if (exchange.statusCode === undefined) return 'pending';
  return `${Math.floor(exchange.statusCode / 100)}xx`;
}

export function matchesFilters(exchange: CapturedExchange, filters: Filters): boolean {
  if (filters.method !== 'ALL' && exchange.method !== filters.method) return false;
  if (filters.status !== 'ALL' && statusClass(exchange) !== filters.status) return false;
  if (filters.query && !compileFilterQuery(filters.query)(exchange)) return false;
  return true;
}

/**
 * Whether a passthrough tunnel exchange (`CapturedExchange.passthrough`) has
 * actually closed. Its `statusCode` is never set even once it's done — that
 * field means something else entirely for a raw tunnel — so `finishedAt` is
 * what distinguishes an open one (still worth the same "pending" treatment
 * as any other in-flight exchange) from a closed one (which isn't pending,
 * and should render as `TLS` rather than an endless `···`). `false` for a
 * non-passthrough exchange, regardless of `finishedAt` — this question only
 * makes sense for a passthrough one.
 */
export function isPassthroughDone(exchange: CapturedExchange): boolean {
  return exchange.passthrough === true && exchange.finishedAt !== undefined;
}
