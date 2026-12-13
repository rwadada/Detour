import type { CapturedExchange, WireExchange } from './types';

/**
 * One exchange without its headers or bodies — what the control API's
 * `GET /exchanges?fields=summary` and `detour mcp`'s `search_exchanges`
 * return, so a page of results stays small enough to read in one go and a
 * caller asks for the full exchange (`GET /exchanges/:id`) only for the few
 * it cares about.
 */
export interface ExchangeSummary {
  id: string;
  startedAt: number;
  method: string;
  url: string;
  host: string;
  protocol: 'HTTP/1.1' | 'HTTP/2';
  statusCode?: number;
  durationMs?: number;
  error?: string;
  requestBodySize: number;
  responseBodySize: number;
  /** The response's `Content-Type`, when it has one. */
  contentType?: string;
  ruleName?: string;
  replayOf?: string;
  passthrough?: true;
  /** The local app that sent it (macOS only, see `CapturedExchange.clientProcess`). */
  clientProcess?: string;
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** `exchange` reduced to an `ExchangeSummary`; absent fields stay absent rather than becoming `undefined` keys. */
export function toExchangeSummary(exchange: CapturedExchange | WireExchange): ExchangeSummary {
  const contentType = firstHeader(exchange.responseHeaders?.['content-type']);
  return {
    id: exchange.id,
    startedAt: exchange.startedAt,
    method: exchange.method,
    url: exchange.url,
    host: exchange.host,
    protocol: exchange.protocol,
    ...(exchange.statusCode !== undefined ? { statusCode: exchange.statusCode } : {}),
    ...(exchange.durationMs !== undefined ? { durationMs: exchange.durationMs } : {}),
    ...(exchange.error !== undefined ? { error: exchange.error } : {}),
    requestBodySize: exchange.requestBodySize,
    responseBodySize: exchange.responseBodySize,
    ...(contentType !== undefined ? { contentType } : {}),
    ...(exchange.ruleName !== undefined ? { ruleName: exchange.ruleName } : {}),
    ...(exchange.replayOf !== undefined ? { replayOf: exchange.replayOf } : {}),
    ...(exchange.passthrough ? { passthrough: true as const } : {}),
    ...(exchange.clientProcess ? { clientProcess: exchange.clientProcess.name } : {}),
  };
}
