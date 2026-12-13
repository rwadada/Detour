import type { IncomingHttpHeaders } from 'node:http';
import type { ExchangeSource } from './controlApi';
import { decodeBody, type BodyKind } from '../../domain/exchange/bodyText';
import { toExchangeSummary, type ExchangeSummary } from '../../domain/exchange/exchangeSummary';
import {
  parseJson,
  redactBody,
  redactHeaderValues,
  redactQuery,
  type Fingerprint,
} from '../../domain/exchange/redaction';
import type { ExchangeTiming, UpstreamCertificate, WireExchange } from '../../domain/exchange/types';

/**
 * What `detour mcp` hands an agent for one exchange: credentials redacted
 * (unless the person started it with `--no-redact`), bodies decoded to text,
 * and everything captured kept in its own field rather than mixed into prose,
 * since a body is whatever the server or app chose to send.
 */

/** How the MCP side treats secrets: `fingerprint` is one per `detour mcp` process, so markers compare within it. */
export interface ViewOptions {
  redact: boolean;
  fingerprint: Fingerprint;
}

export interface BodyView {
  kind: BodyKind;
  /** The decoded body (redacted, JSON pretty-printed); absent for binary and gRPC. */
  text?: string;
  /** Bytes on the wire, however much of it was captured. */
  size: number;
  /** Capture stopped at its size cap, so `text` is only the start of the body. */
  captureTruncated: boolean;
  /** `text` was cut to the caller's `maxBodyChars`. */
  outputTruncated: boolean;
  /** A keyed hash of the captured bytes — equal bodies compare equal within this `detour mcp` process, and only there. */
  fingerprint: string;
  decodeError?: string;
  /** Redaction is on and this body has no field names to redact by (plain text, HTML, XML…), so `text` is left out; `detour mcp --no-redact` shows it. */
  withheld?: true;
}

/** Headers as `get_exchange` shows them. */
export type HeaderView = Record<string, string | string[] | undefined>;

export interface ExchangeView {
  summary: ExchangeSummary;
  source: ExchangeSource;
  request?: { headers: HeaderView; body?: BodyView };
  response?: {
    statusCode?: number;
    statusMessage?: string;
    headers: HeaderView;
    body?: BodyView;
  };
  timing?: ExchangeTiming;
  certificate?: UpstreamCertificate;
}

export type ExchangePart = 'request' | 'response' | 'timing' | 'certificate';

/** Headers whose value is a URL that may carry a secret in its query (an OAuth redirect's `code`, a signed link). */
const URL_HEADERS = new Set(['location', 'content-location', 'referer']);

/** A URL with its sensitive query values redacted, when redaction is on. */
export function viewUrl(url: string, options: ViewOptions): string {
  return options.redact ? redactQuery(url, options.fingerprint) : url;
}

/** Headers with credential values redacted (and the query of URL-valued headers), when redaction is on. */
export function viewHeaders(
  headers: Readonly<IncomingHttpHeaders> | undefined,
  options: ViewOptions,
): Record<string, string | string[] | undefined> {
  if (!headers) return {};
  if (!options.redact) return { ...headers };
  const redacted = redactHeaderValues(headers, options.fingerprint);
  for (const [name, value] of Object.entries(redacted)) {
    if (!URL_HEADERS.has(name.toLowerCase()) || value === undefined) continue;
    redacted[name] = Array.isArray(value)
      ? value.map((v) => redactQuery(v, options.fingerprint))
      : redactQuery(value, options.fingerprint);
  }
  return redacted;
}

export function viewSummary(exchange: WireExchange, options: ViewOptions): ExchangeSummary {
  const summary = toExchangeSummary(exchange);
  return { ...summary, url: viewUrl(summary.url, options) };
}

/** Pretty-printed when it parses as JSON, as it was otherwise. */
function prettyJson(text: string): string {
  const parsed = parseJson(text);
  return parsed.ok ? JSON.stringify(parsed.value, null, 2) : text;
}

/** The decoded, redacted text of a body — what both `get_exchange` and `compare_exchanges` read. */
export function bodyText(
  base64: string,
  headers: Readonly<IncomingHttpHeaders> | undefined,
  options: ViewOptions,
): { kind: BodyKind; text?: string; decodeError?: string; withheld?: true } {
  const decoded = decodeBody(Buffer.from(base64, 'base64'), headers);
  if (decoded.text === undefined || !options.redact) return decoded;
  // JSON and form by the kind decodeBody settled on (it also sniffs JSON with no telling Content-Type), so the two
  // always agree; anything else by its own Content-Type, which multipart needs for its boundary.
  const contentType = REDACT_AS[decoded.kind] ?? headerText(headers?.['content-type']);
  const redacted = redactBody(decoded.text, contentType, options.fingerprint);
  if ('text' in redacted) return { ...decoded, text: redacted.text };
  return { kind: decoded.kind, withheld: true };
}

/** The body kinds read as one fixed Content-Type, whatever the header says. */
const REDACT_AS: Partial<Record<BodyKind, string>> = {
  json: 'application/json',
  form: 'application/x-www-form-urlencoded',
};

function headerText(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value.join(', ') : value;
}

interface BodyInput {
  base64: string | undefined;
  size: number;
  truncated: boolean | undefined;
  headers: Readonly<IncomingHttpHeaders> | undefined;
}

function viewBody(input: BodyInput, maxChars: number, options: ViewOptions): BodyView | undefined {
  if (input.base64 === undefined || input.base64 === '') {
    if (input.size === 0) return undefined;
    // Sent, but nothing captured (still in flight, or a passthrough tunnel).
    return { kind: 'binary', size: input.size, captureTruncated: true, outputTruncated: false, fingerprint: '' };
  }
  const { kind, text, decodeError, withheld } = bodyText(input.base64, input.headers, options);
  let full = text;
  if (full !== undefined && kind === 'json') full = prettyJson(full);
  const outputTruncated = full !== undefined && full.length > maxChars;
  return {
    kind,
    ...(full !== undefined ? { text: outputTruncated ? full.slice(0, maxChars) : full } : {}),
    size: input.size,
    captureTruncated: input.truncated === true,
    outputTruncated,
    fingerprint: options.fingerprint(input.base64),
    ...(decodeError !== undefined ? { decodeError } : {}),
    ...(withheld ? { withheld } : {}),
  };
}

/** One exchange as `get_exchange` returns it: only the `parts` asked for, bodies cut to `maxBodyChars`. */
export function viewExchange(
  exchange: WireExchange,
  source: ExchangeSource,
  request: { parts: readonly ExchangePart[]; maxBodyChars: number },
  options: ViewOptions,
): ExchangeView {
  const parts = new Set(request.parts);
  const view: ExchangeView = { summary: viewSummary(exchange, options), source };
  if (parts.has('request')) {
    const body = viewBody(
      {
        base64: exchange.requestBody,
        size: exchange.requestBodySize,
        truncated: exchange.requestBodyTruncated,
        headers: exchange.requestHeaders,
      },
      request.maxBodyChars,
      options,
    );
    view.request = { headers: viewHeaders(exchange.requestHeaders, options), ...(body ? { body } : {}) };
  }
  if (parts.has('response') && (exchange.statusCode !== undefined || exchange.responseHeaders !== undefined)) {
    const body = viewBody(
      {
        base64: exchange.responseBody,
        size: exchange.responseBodySize,
        truncated: exchange.responseBodyTruncated,
        headers: exchange.responseHeaders,
      },
      request.maxBodyChars,
      options,
    );
    view.response = {
      ...(exchange.statusCode !== undefined ? { statusCode: exchange.statusCode } : {}),
      ...(exchange.statusMessage ? { statusMessage: exchange.statusMessage } : {}),
      headers: viewHeaders(exchange.responseHeaders, options),
      ...(body ? { body } : {}),
    };
  }
  if (parts.has('timing') && exchange.timing) view.timing = exchange.timing;
  if (parts.has('certificate') && exchange.certificate) view.certificate = exchange.certificate;
  return view;
}
