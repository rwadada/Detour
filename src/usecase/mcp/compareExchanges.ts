import type { IncomingHttpHeaders } from 'node:http';
import {
  diffJson,
  diffKeyed,
  flattenHeaders,
  splitUrl,
  VOLATILE_HEADER_NAMES,
  type JsonDiff,
  type KeyedDiff,
} from '../../domain/exchange/exchangeDiff';
import type { ExchangeSummary } from '../../domain/exchange/exchangeSummary';
import { parseJson } from '../../domain/exchange/redaction';
import type { WireExchange } from '../../domain/exchange/types';
import { bodyText, viewHeaders, viewSummary, viewUrl, type ViewOptions } from './exchangeView';

/**
 * `compare_exchanges`: two exchanges side by side, reduced to what differs —
 * the request that worked against the one that didn't, without reading both
 * in full. Redaction happens before the comparison, so a credential shows up
 * only as "changed" (its fingerprint differs) or not at all (it's the same).
 */

export type BodyDiff =
  | { json: JsonDiff }
  | { textChanged: true; kinds: [string, string]; sizes: [number, number]; fingerprints: [string, string] };

export interface ExchangeComparison {
  base: ExchangeSummary;
  target: ExchangeSummary;
  request: {
    method?: [string, string];
    path?: [string, string];
    query: KeyedDiff;
    headers: KeyedDiff;
    body?: BodyDiff;
  };
  response: {
    status?: [number | null, number | null];
    headers: KeyedDiff;
    body?: BodyDiff;
  };
  durationMs: [number | null, number | null];
  /** Header names left out of the header diffs (the volatile defaults plus the caller's). */
  ignoredHeaders: string[];
}

interface Side {
  base64: string | undefined;
  size: number;
  headers: Readonly<IncomingHttpHeaders> | undefined;
}

/** How two bodies differ; `undefined` when their captured bytes are identical. */
function diffBodies(a: Side, b: Side, options: ViewOptions): BodyDiff | undefined {
  if ((a.base64 ?? '') === (b.base64 ?? '')) return undefined;
  const left = a.base64 ? bodyText(a.base64, a.headers, options) : { kind: 'text' as const, text: '' };
  const right = b.base64 ? bodyText(b.base64, b.headers, options) : { kind: 'text' as const, text: '' };
  if (left.kind === 'json' && right.kind === 'json' && left.text !== undefined && right.text !== undefined) {
    const l = parseJson(left.text);
    const r = parseJson(right.text);
    if (l.ok && r.ok) return { json: diffJson(l.value, r.value) };
  }
  return {
    textChanged: true,
    kinds: [left.kind, right.kind],
    sizes: [a.size, b.size],
    fingerprints: [a.base64 ? options.fingerprint(a.base64) : '', b.base64 ? options.fingerprint(b.base64) : ''],
  };
}

function pair<T>(a: T, b: T): [T, T] | undefined {
  return a === b ? undefined : [a, b];
}

function diffUrls(a: string, b: string): { path?: [string, string]; query: KeyedDiff } {
  const left = splitUrl(a);
  const right = splitUrl(b);
  if (!left || !right) {
    return { ...(a !== b ? { path: [a, b] as [string, string] } : {}), query: { added: [], removed: [], changed: [] } };
  }
  const path = pair(left.path, right.path);
  return { ...(path ? { path } : {}), query: diffKeyed(left.query, right.query) };
}

/** Compares `base` against `target` (both as the control API returns them). */
export function compareExchanges(
  base: WireExchange,
  target: WireExchange,
  ignoreHeaders: readonly string[],
  options: ViewOptions,
): ExchangeComparison {
  const ignored = [...new Set([...VOLATILE_HEADER_NAMES, ...ignoreHeaders.map((h) => h.toLowerCase())])];
  const ignore = new Set(ignored);
  const headerDiff = (x: IncomingHttpHeaders | undefined, y: IncomingHttpHeaders | undefined) =>
    diffKeyed(flattenHeaders(viewHeaders(x, options)), flattenHeaders(viewHeaders(y, options)), ignore);

  const method = pair(base.method, target.method);
  const status = pair(base.statusCode ?? null, target.statusCode ?? null);
  const requestBody = diffBodies(
    { base64: base.requestBody, size: base.requestBodySize, headers: base.requestHeaders },
    { base64: target.requestBody, size: target.requestBodySize, headers: target.requestHeaders },
    options,
  );
  const responseBody = diffBodies(
    { base64: base.responseBody, size: base.responseBodySize, headers: base.responseHeaders },
    { base64: target.responseBody, size: target.responseBodySize, headers: target.responseHeaders },
    options,
  );
  return {
    base: viewSummary(base, options),
    target: viewSummary(target, options),
    request: {
      ...(method ? { method } : {}),
      ...diffUrls(viewUrl(base.url, options), viewUrl(target.url, options)),
      headers: headerDiff(base.requestHeaders, target.requestHeaders),
      ...(requestBody ? { body: requestBody } : {}),
    },
    response: {
      ...(status ? { status } : {}),
      headers: headerDiff(base.responseHeaders, target.responseHeaders),
      ...(responseBody ? { body: responseBody } : {}),
    },
    durationMs: [base.durationMs ?? null, target.durationMs ?? null],
    ignoredHeaders: ignored,
  };
}
