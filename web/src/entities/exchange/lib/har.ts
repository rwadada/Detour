import type { CapturedExchange, ExchangeTiming, HeaderMap } from '@/shared/api';
import type { HarContent, HarEntry, HarLog, HarNameValue } from '@detour/domain/exchange/harExport';

/**
 * HAR 1.2 import (issue #19). Export lives in `src/domain/exchange/harExport.ts`
 * (shared with the control API's `GET /exchanges?format=har`, so the two write
 * the same file) and is re-exported from here; this side reads a HAR back —
 * a Detour-authored one through its `_detour` extension, losslessly, and a
 * foreign one (Chrome/Firefox DevTools, a load tester) from its standard fields.
 */

export { exchangesToHar, type HarLog } from '@detour/domain/exchange/harExport';

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function harListToHeaders(list: HarNameValue[] | undefined): HeaderMap {
  const headers: HeaderMap = {};
  for (const { name, value } of list ?? []) {
    const key = name.toLowerCase();
    const existing = headers[key];
    if (existing === undefined) {
      headers[key] = value;
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      headers[key] = [existing, value];
    }
  }
  return headers;
}

let importCounter = 0;

/** Re-encodes a foreign HAR entry's `response.content` back to base64, respecting its `encoding` field when the source already gave us base64. */
function decodeHarResponseBody(content: HarContent): string | undefined {
  if (!content.text) return undefined;
  if (content.encoding === 'base64') return content.text;
  return utf8ToBase64(content.text);
}

function nextImportedId(fallbackIndex: number): string {
  importCounter += 1;
  return `imported-${fallbackIndex}-${importCounter}`;
}

/**
 * The inverse of `harTimingsOf`, for a foreign HAR with no `_detour.timing`
 * to read exactly instead (see `harEntryToExchange`). `-1` means "not
 * measured" per the HAR 1.2 spec; `connect` folds TCP+TLS together there,
 * so `tcpMs` is recovered by subtracting `ssl` back out when both are
 * present. `send`+`wait` are summed into `ttfbMs`, which covers request
 * upload too (see `ExchangeTiming.ttfbMs`'s own doc comment) — so does the
 * HAR pair together. `connectionReused` has no standard HAR field and is
 * never derived here. Returns `undefined` when every field is absent/`-1`
 * (no timing data at all — most real-world HAR exports only fill in a
 * subset, if any) rather than an all-fields-undefined `{}` that would
 * render identically in the Waterfall but isn't quite the same claim.
 *
 * `timings` is only *typed* as having every field required — nothing here
 * runtime-validates a parsed JSON file against that shape, so a foreign
 * HAR omitting one is read the same as it being `-1`.
 */
/**
 * `typeof value === 'number'`, not `value !== undefined` — a malformed
 * HAR's numeric field can just as easily be `null` (JSON has no
 * `undefined`), and `null >= 0` evaluates to `true` in JavaScript
 * (relational comparisons coerce `null` to `0`), so a naive `value !==
 * undefined && value >= 0` check would let a `null` field through
 * disguised as a real, non-negative measurement (agy code review).
 * Returns `undefined` for anything that isn't actually a non-negative
 * number, `-1` (HAR's own "not measured" sentinel) included.
 */
function nonNegativeNumberOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' && value >= 0 ? value : undefined;
}

function deriveTimingFromHar(timings: HarEntry['timings'] | undefined): ExchangeTiming | undefined {
  const t = timings as Partial<HarEntry['timings']> | undefined;
  if (!t) return undefined;

  const dnsMs = nonNegativeNumberOrUndefined(t.dns);
  const sslMs = nonNegativeNumberOrUndefined(t.ssl);
  const connectMs = nonNegativeNumberOrUndefined(t.connect);
  const tcpMs = connectMs !== undefined ? Math.max(connectMs - (sslMs ?? 0), 0) : undefined;
  const sendMs = nonNegativeNumberOrUndefined(t.send);
  const waitMs = nonNegativeNumberOrUndefined(t.wait);
  const ttfbMs = sendMs !== undefined || waitMs !== undefined ? (sendMs ?? 0) + (waitMs ?? 0) : undefined;
  const transferMs = nonNegativeNumberOrUndefined(t.receive);

  if (
    dnsMs === undefined &&
    tcpMs === undefined &&
    sslMs === undefined &&
    ttfbMs === undefined &&
    transferMs === undefined
  ) {
    return undefined;
  }
  return { dnsMs, tcpMs, tlsMs: sslMs, ttfbMs, transferMs };
}

function harEntryToExchange(entry: HarEntry, fallbackIndex: number): CapturedExchange {
  const ext = entry._detour;
  const startedAt = Date.parse(entry.startedDateTime) || Date.now();
  const durationMs = nonNegativeNumberOrUndefined(entry.time);

  const requestBody =
    ext?.requestBodyBase64 ?? (entry.request.postData ? utf8ToBase64(entry.request.postData.text) : undefined);
  const responseBody = ext?.responseBodyBase64 ?? decodeHarResponseBody(entry.response.content);

  return {
    id: ext?.id ?? nextImportedId(fallbackIndex),
    method: entry.request.method,
    url: entry.request.url,
    host: ext?.host ?? safeHostOf(entry.request.url),
    isSSL: ext?.isSSL ?? entry.request.url.startsWith('https:'),
    protocol: ext?.protocol ?? (entry.request.httpVersion === 'HTTP/2' ? 'HTTP/2' : 'HTTP/1.1'),
    requestHeaders: harListToHeaders(entry.request.headers),
    requestBodySize: nonNegativeNumberOrUndefined(entry.request.bodySize) ?? requestBody?.length ?? 0,
    requestBody,
    requestBodyTruncated: ext?.requestBodyTruncated,
    startedAt,
    statusCode: entry.response.status || undefined,
    statusMessage: ext?.statusMessage ?? entry.response.statusText,
    responseHeaders: harListToHeaders(entry.response.headers),
    responseBodySize: nonNegativeNumberOrUndefined(entry.response.bodySize) ?? responseBody?.length ?? 0,
    responseBody,
    responseBodyTruncated: ext?.responseBodyTruncated,
    finishedAt: durationMs !== undefined ? startedAt + durationMs : undefined,
    durationMs,
    // Not `ext?.timing ?? deriveTimingFromHar(...)`: a Detour-authored HAR
    // (`ext` present) whose exchange genuinely had no `timing` at all
    // would otherwise have one fabricated here from the approximated
    // standard `timings` fields `harTimingsOf` still writes for other
    // tools' benefit — `ext.timing` being undefined in that case means
    // exactly that, not "fall back to deriving it". Only derive at all for
    // a genuinely foreign HAR, which has no `_detour` extension to trust instead.
    timing: ext ? ext.timing : deriveTimingFromHar(entry.timings),
    error: ext?.error,
    ruleName: ext?.ruleName,
    certificate: ext?.certificate,
    upstreamProtocol: ext?.upstreamProtocol,
  };
}

function safeHostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

export function harToExchanges(har: HarLog): CapturedExchange[] {
  return har.log.entries.map((entry, index) => harEntryToExchange(entry, index));
}

/** True when `value` looks like a HAR 1.2 document (has a `log.entries` array). */
function isHarLike(value: unknown): value is HarLog {
  if (typeof value !== 'object' || value === null) return false;
  const log = (value as { log?: unknown }).log;
  return typeof log === 'object' && log !== null && Array.isArray((log as { entries?: unknown }).entries);
}

/** True when `value` looks like our own native JSON export (a plain array of captured exchanges). */
function isExchangeArray(value: unknown): value is CapturedExchange[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) => typeof item === 'object' && item !== null && 'id' in item && 'method' in item && 'url' in item,
    )
  );
}

/**
 * Parses a saved log file's text content — either a HAR 1.2 document or a
 * native Detour JSON export — into `CapturedExchange[]` for the LogViewer.
 * Throws a descriptive `Error` (shown to the user) on anything else.
 */
export function parseImportedLog(text: string): CapturedExchange[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Couldn't parse this file as JSON. Choose a HAR 1.2 file or a Detour JSON export.");
  }
  if (isHarLike(parsed)) return harToExchanges(parsed);
  if (isExchangeArray(parsed)) return parsed;
  throw new Error('Unrecognized file format. Choose a HAR 1.2 file or a Detour JSON export.');
}
