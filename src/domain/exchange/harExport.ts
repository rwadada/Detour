/**
 * HAR 1.2 export (issue #19), shared by the dashboard's Export menu and the
 * control API's `GET /exchanges?format=har` so both write the same file.
 *
 * HAR is a lossy format relative to `CapturedExchange` — it has no fields for
 * `id`, `ruleName`, `error`, `protocol`, or truncation flags, and its body
 * fields are plain text with no first-class "this is base64" marker. Rather
 * than choose between "HAR that other tools can read" and "round-trips
 * losslessly through our own importer", every entry carries both: standard
 * HAR fields for interop with Chrome/Firefox/other HAR consumers, plus a
 * `_detour` extension (the `_` prefix is HAR's documented convention for
 * custom fields, see http://www.softwareishard.com/blog/har-12-spec/#extension)
 * that round-trips a re-imported Detour HAR back to the exact original
 * exchange (the dashboard's importer, `web/src/entities/exchange/lib/har.ts`).
 *
 * Imported by the dashboard (`@detour/domain/exchange/harExport`), so like
 * `filterExpression.ts` this module imports nothing and uses no Node-only API
 * (see web/tsconfig.app.json): its input types are structural, satisfied by
 * both the backend's `WireExchange` and the dashboard's `CapturedExchange`.
 */

/** A Node-style headers object (a value may be a string or, e.g. `set-cookie`, several). */
export type HarHeaderMap = Readonly<Record<string, string | string[] | undefined>>;

/** `ExchangeTiming` (src/domain/exchange/types.ts), as far as HAR export reads it. */
export interface HarExchangeTiming {
  dnsMs?: number;
  tcpMs?: number;
  tlsMs?: number;
  ttfbMs?: number;
  transferMs?: number;
  connectionReused?: boolean;
}

/** `UpstreamCertificate` (src/domain/exchange/types.ts), carried through `_detour` unchanged. */
export interface HarUpstreamCertificate {
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  subjectAltName?: string;
  fingerprint256: string;
  authorized: boolean;
  authorizationError?: string;
  fromReusedConnection?: boolean;
}

/** What HAR export reads from an exchange — a `WireExchange`'s shape: bodies are base64. */
export interface HarSourceExchange {
  id: string;
  method: string;
  url: string;
  host: string;
  isSSL: boolean;
  protocol: 'HTTP/1.1' | 'HTTP/2';
  upstreamProtocol?: 'HTTP/1.1' | 'HTTP/2';
  requestHeaders: HarHeaderMap;
  requestBodySize: number;
  requestBody?: string;
  requestBodyTruncated?: boolean;
  startedAt: number;
  statusCode?: number;
  statusMessage?: string;
  responseHeaders?: HarHeaderMap;
  responseBodySize: number;
  responseBody?: string;
  responseBodyTruncated?: boolean;
  durationMs?: number;
  timing?: HarExchangeTiming;
  certificate?: HarUpstreamCertificate;
  error?: string;
  ruleName?: string;
}

export interface HarNameValue {
  name: string;
  value: string;
}

export interface HarPostData {
  mimeType: string;
  text: string;
}

export interface HarContent {
  size: number;
  mimeType: string;
  text?: string;
  /** Present only when `text` is base64 (binary/undecodable body) — matches the official HAR 1.2 field. */
  encoding?: 'base64';
}

/** Fields an exchange has that HAR's schema has no slot for; recovered on import when present. */
export interface DetourHarExtension {
  id: string;
  host: string;
  isSSL: boolean;
  protocol: HarSourceExchange['protocol'];
  requestBodyBase64?: string;
  requestBodyTruncated?: boolean;
  responseBodyBase64?: string;
  responseBodyTruncated?: boolean;
  statusMessage?: string;
  ruleName?: string;
  error?: string;
  /** The upstream server's real TLS certificate (issue #160) — no standard HAR field for it. */
  certificate?: HarUpstreamCertificate;
  /** Which protocol the proxy→upstream leg actually spoke (issue #166) — independent of `protocol` above (the client-facing side); no standard HAR field distinguishes the two. */
  upstreamProtocol?: HarSourceExchange['upstreamProtocol'];
  /**
   * The exact DNS/TCP/TLS/TTFB/transfer breakdown (issue #140), including
   * `connectionReused` — no standard HAR field for the last one, and the
   * standard `timings` object below is lossy for the rest (its `connect`
   * folds TCP+TLS together per the HAR 1.2 spec, and it has no field at
   * all for "no connection was made because this rode a reused socket").
   * Re-importing a Detour-authored HAR reads this instead of deriving from
   * `timings`, for an exact round-trip.
   */
  timing?: HarExchangeTiming;
}

export interface HarEntry {
  startedDateTime: string;
  time: number;
  request: {
    method: string;
    url: string;
    httpVersion: string;
    cookies: HarNameValue[];
    headers: HarNameValue[];
    queryString: HarNameValue[];
    postData?: HarPostData;
    headersSize: -1;
    bodySize: number;
  };
  response: {
    status: number;
    statusText: string;
    httpVersion: string;
    cookies: HarNameValue[];
    headers: HarNameValue[];
    content: HarContent;
    redirectURL: string;
    headersSize: -1;
    bodySize: number;
  };
  cache: Record<string, never>;
  /**
   * HAR 1.2's standard timing breakdown. `dns`/`connect`/`ssl` are omitted
   * by us on export in favor of the `_detour.timing` extension above (see
   * its own doc comment on why they'd be lossy); a foreign HAR (e.g. from
   * Chrome DevTools) does set them, and `-1` means "not measured" per the
   * spec, same as absent.
   */
  timings: { dns?: number; connect?: number; ssl?: number; send: number; wait: number; receive: number };
  _detour?: DetourHarExtension;
}

export interface HarLog {
  log: {
    version: '1.2';
    creator: { name: string; version: string };
    entries: HarEntry[];
  };
}

/** Who wrote a HAR — its `log.creator`. */
export interface HarCreator {
  name: string;
  version: string;
}

/** Decodes base64 to bytes — `atob` by default; the backend hands in `Buffer`'s much faster decoder. */
export type Base64ToBytes = (base64: string) => Uint8Array;

export interface HarExportOptions {
  /** `log.creator`; the dashboard's by default. */
  creator?: HarCreator;
  base64ToBytes?: Base64ToBytes;
}

const DASHBOARD_CREATOR: HarCreator = { name: 'Detour Dashboard', version: '1' };

/**
 * Base64 to bytes with only what a browser has. A plain loop rather than
 * `Uint8Array.from(binary, fn)`: the per-byte callback is many times slower,
 * which a full backlog of 256 KiB bodies turns into seconds.
 */
function browserBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** True for bytes that mean "this was binary, not text" once decoded — the Unicode replacement char, or a raw control byte other than tab/LF/CR. */
function looksBinary(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (text[i] === '\uFFFD') return true;
    if (code <= 0x08 || (code >= 0x0e && code <= 0x1f)) return true;
  }
  return false;
}

/** Best-effort decode: returns the UTF-8 text if the base64 payload is valid UTF-8, else undefined. */
function tryDecodeBase64Text(base64: string, toBytes: Base64ToBytes): string | undefined {
  try {
    const text = new TextDecoder().decode(toBytes(base64));
    return looksBinary(text) ? undefined : text;
  } catch {
    return undefined;
  }
}

function headersToHarList(headers: HarHeaderMap | undefined): HarNameValue[] {
  if (!headers) return [];
  const list: HarNameValue[] = [];
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const v of value) list.push({ name, value: v });
    } else {
      list.push({ name, value });
    }
  }
  return list;
}

function queryStringOf(url: string): HarNameValue[] {
  try {
    return Array.from(new URL(url).searchParams.entries()).map(([name, value]) => ({ name, value }));
  } catch {
    return [];
  }
}

function contentTypeOf(headers: HarHeaderMap | undefined): string {
  const value = headers?.['content-type'];
  return (Array.isArray(value) ? value[0] : value) ?? 'application/octet-stream';
}

/** The HAR `response.content` text/encoding pair: decoded text when possible, else the raw base64 marked `encoding: 'base64'`. Omitted entirely when there's no body. */
function harResponseContentText(
  responseBody: string | undefined,
  responseText: string | undefined,
): Pick<HarContent, 'text' | 'encoding'> {
  if (!responseBody) return {};
  if (responseText !== undefined) return { text: responseText };
  return { text: responseBody, encoding: 'base64' };
}

/**
 * Builds the standard HAR `timings` object from Detour's own DNS/TCP/TLS/
 * TTFB/transfer breakdown (issue #140/#167) — `dns`/`ssl` map directly,
 * `connect` folds TCP+TLS together (HAR 1.2: "If [ssl] is defined then the
 * time is also included in the connect field"), and `wait` takes `ttfbMs`
 * (which, like HAR's `wait`, covers request upload too — see
 * `ExchangeTiming.ttfbMs`'s own doc comment) with `receive` from
 * `transferMs`. `-1` is HAR's own "not measured" sentinel. Falls back to
 * the pre-#167 behavior (everything folded into `wait`) when there's no
 * `timing` at all — an exchange that never reached upstream, or one
 * without a granular breakdown to begin with.
 */
function harTimingsOf(timing: HarExchangeTiming | undefined, durationMs: number | undefined): HarEntry['timings'] {
  if (!timing) return { dns: -1, connect: -1, ssl: -1, send: 0, wait: durationMs ?? 0, receive: 0 };
  const hasConnect = timing.tcpMs !== undefined || timing.tlsMs !== undefined;
  return {
    dns: timing.dnsMs ?? -1,
    connect: hasConnect ? (timing.tcpMs ?? 0) + (timing.tlsMs ?? 0) : -1,
    ssl: timing.tlsMs ?? -1,
    send: 0,
    wait: timing.ttfbMs ?? durationMs ?? 0,
    receive: timing.transferMs ?? 0,
  };
}

function exchangeToHarEntry(exchange: HarSourceExchange, toBytes: Base64ToBytes): HarEntry {
  const requestText = exchange.requestBody ? tryDecodeBase64Text(exchange.requestBody, toBytes) : undefined;
  const responseText = exchange.responseBody ? tryDecodeBase64Text(exchange.responseBody, toBytes) : undefined;

  return {
    startedDateTime: new Date(exchange.startedAt).toISOString(),
    time: exchange.durationMs ?? 0,
    request: {
      method: exchange.method,
      url: exchange.url,
      httpVersion: exchange.protocol,
      cookies: [],
      headers: headersToHarList(exchange.requestHeaders),
      queryString: queryStringOf(exchange.url),
      postData: exchange.requestBody
        ? { mimeType: contentTypeOf(exchange.requestHeaders), text: requestText ?? exchange.requestBody }
        : undefined,
      headersSize: -1,
      bodySize: exchange.requestBodySize,
    },
    response: {
      status: exchange.statusCode ?? 0,
      statusText: exchange.statusMessage ?? '',
      httpVersion: exchange.protocol,
      cookies: [],
      headers: headersToHarList(exchange.responseHeaders),
      content: {
        size: exchange.responseBodySize,
        mimeType: contentTypeOf(exchange.responseHeaders),
        ...harResponseContentText(exchange.responseBody, responseText),
      },
      redirectURL: '',
      headersSize: -1,
      bodySize: exchange.responseBodySize,
    },
    cache: {},
    timings: harTimingsOf(exchange.timing, exchange.durationMs),
    _detour: {
      id: exchange.id,
      host: exchange.host,
      isSSL: exchange.isSSL,
      protocol: exchange.protocol,
      requestBodyBase64: exchange.requestBody,
      requestBodyTruncated: exchange.requestBodyTruncated,
      responseBodyBase64: exchange.responseBody,
      responseBodyTruncated: exchange.responseBodyTruncated,
      statusMessage: exchange.statusMessage,
      ruleName: exchange.ruleName,
      error: exchange.error,
      certificate: exchange.certificate,
      upstreamProtocol: exchange.upstreamProtocol,
      timing: exchange.timing,
    },
  };
}

/** A HAR 1.2 document of `exchanges`, in the order given. */
export function exchangesToHar(exchanges: readonly HarSourceExchange[], options: HarExportOptions = {}): HarLog {
  const creator = options.creator ?? DASHBOARD_CREATOR;
  const toBytes = options.base64ToBytes ?? browserBase64ToBytes;
  return {
    log: {
      version: '1.2',
      creator: { name: creator.name, version: creator.version },
      entries: exchanges.map((exchange) => exchangeToHarEntry(exchange, toBytes)),
    },
  };
}
