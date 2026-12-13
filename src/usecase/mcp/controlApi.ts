import type { ExchangeSummary } from '../../domain/exchange/exchangeSummary';
import type { FocusState, InterceptState, WireExchange } from '../../domain/exchange/types';

/**
 * The running Detour's control API (issue #212) as `detour mcp` reads it —
 * implemented over loopback HTTP by `infra/mcp/controlClient.ts`, replaced by
 * a fake in tests.
 */
/** Where an exchange was read from: the in-memory backlog, or the `--persist` database. */
export type ExchangeSource = 'live' | 'history';

export interface FetchedExchange {
  exchange: WireExchange;
  source: ExchangeSource;
}

export interface ControlApi {
  /** `GET /health`, plus where the instance runs (from its run-state file). */
  health(): Promise<SessionHealth>;
  /** `GET /exchanges?fields=summary&order=newest…` — one newest-first page of summaries. */
  searchExchanges(params: ExchangeSearch): Promise<SummaryPage>;
  /** `GET /exchanges/:id` — one exchange in full; rejects with `ControlApiError` 404 when there is no such id. */
  getExchange(id: string): Promise<FetchedExchange>;
}

export interface SessionHealth {
  version: string | null;
  pid: number;
  proxyPort: number;
  dashboardPort?: number;
  controlPort: number;
  intercept: InterceptState;
  focus: FocusState;
  persist: boolean;
  /** `oldestStartedAt`/`oldestId`: the backlog's last exchange in newest-first order (`null` when it is empty). */
  backlog: { count: number; capacity: number; oldestStartedAt: number | null; oldestId: string | null };
}

export interface ExchangeSearch {
  source: ExchangeSource;
  q?: string;
  since?: number;
  until?: number;
  limit: number;
  before?: { startedAt: number; id: string };
  /** Match `q` against exchanges as redaction shows them, not as captured (`match=redacted`). */
  redacted?: boolean;
}

export interface SummaryPage {
  exchanges: ExchangeSummary[];
  hasMore: boolean;
  /** `'redacted'` when the session honoured `match=redacted`; absent from one that matched what was captured. */
  matched?: 'redacted';
  next?: { before: number; beforeId: string };
}

/**
 * There is nothing to talk to: Detour isn't running on the port, runs without
 * `--control-port`, or no access token is at hand. The message says what to
 * do about it, in words an agent can pass on to the person at the keyboard.
 */
export class ControlUnavailableError extends Error {
  override readonly name = 'ControlUnavailableError';
}

/** The control API answered, with an error status. */
export class ControlApiError extends Error {
  override readonly name = 'ControlApiError';
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
