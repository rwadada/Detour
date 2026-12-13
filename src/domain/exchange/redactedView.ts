import type { IncomingHttpHeaders } from 'node:http';
import { decodeBody, firstHeader, type BodyKind } from './bodyText';
import type { FilterableExchange } from './filterExpression';
import { redactBody, redactHeaderValues, redactQuery, type Fingerprint } from './redaction';
import type { CapturedExchange } from './types';

/**
 * An exchange as `detour mcp` shows it with redaction on, field by field:
 * what an agent reads (`get_exchange`) and what its searches are matched
 * against (`search_exchanges`), so a search can't find out more than reading
 * the exchange would show.
 */

/** Headers whose value is a URL that may carry a secret in its query (an OAuth redirect's `code`, a signed link). */
const URL_HEADERS = new Set(['location', 'content-location', 'referer']);

/** Headers with credential values redacted, and the sensitive query values of URL-valued headers. */
export function redactedHeaders(
  headers: Readonly<IncomingHttpHeaders>,
  fingerprint: Fingerprint,
): Record<string, string | string[] | undefined> {
  const redacted = redactHeaderValues(headers, fingerprint);
  for (const [name, value] of Object.entries(redacted)) {
    if (!URL_HEADERS.has(name.toLowerCase()) || value === undefined) continue;
    redacted[name] = Array.isArray(value)
      ? value.map((v) => redactQuery(v, fingerprint))
      : redactQuery(value, fingerprint);
  }
  return redacted;
}

/** A body decoded to text and redacted; `withheld` when it is text that can't be redacted field by field. */
export interface RedactedBodyText {
  kind: BodyKind;
  text?: string;
  decodeError?: string;
  withheld?: true;
}

/** The body kinds read as one fixed Content-Type, whatever the header says. */
const REDACT_AS: Partial<Record<BodyKind, string>> = {
  json: 'application/json',
  form: 'application/x-www-form-urlencoded',
};

/** A captured body decoded (by its message's headers) and redacted. */
export function redactedBodyText(
  bytes: Buffer,
  headers: Readonly<IncomingHttpHeaders> | undefined,
  fingerprint: Fingerprint,
): RedactedBodyText {
  const decoded = decodeBody(bytes, headers);
  if (decoded.text === undefined) return decoded;
  // JSON and form by the kind decodeBody settled on (it also sniffs JSON with no telling Content-Type), so the two
  // always agree; anything else by its own Content-Type, which multipart needs for its boundary.
  const contentType = REDACT_AS[decoded.kind] ?? firstHeader(headers?.['content-type']);
  const redacted = redactBody(decoded.text, contentType, fingerprint);
  if ('text' in redacted) return { ...decoded, text: redacted.text };
  return { kind: decoded.kind, withheld: true };
}

/** A body as a search sees it with redaction on: its redacted text, and nothing at all when it is withheld or not text. */
function searchableBody(
  bytes: Buffer | undefined,
  headers: Readonly<IncomingHttpHeaders> | undefined,
  fingerprint: Fingerprint,
): Uint8Array | undefined {
  if (bytes === undefined) return undefined;
  return Buffer.from(redactedBodyText(bytes, headers, fingerprint).text ?? '', 'utf8');
}

/**
 * The fields a filter expression reads, redacted as `detour mcp` shows them:
 * the URL's sensitive query values, credential headers and sensitive body
 * fields replaced by markers, and bodies it withholds left empty. Bodies are
 * decoded and redacted only when a term reads them (and then once).
 */
export function redactedFilterView(exchange: CapturedExchange, fingerprint: Fingerprint): FilterableExchange {
  const view: FilterableExchange = {
    url: redactQuery(exchange.url, fingerprint),
    host: exchange.host,
    method: exchange.method,
    protocol: exchange.protocol,
    ...(exchange.statusCode !== undefined ? { statusCode: exchange.statusCode } : {}),
    ...(exchange.passthrough !== undefined ? { passthrough: exchange.passthrough } : {}),
    requestHeaders: redactedHeaders(exchange.requestHeaders, fingerprint),
    ...(exchange.responseHeaders ? { responseHeaders: redactedHeaders(exchange.responseHeaders, fingerprint) } : {}),
    responseBodySize: exchange.responseBodySize,
    ...(exchange.durationMs !== undefined ? { durationMs: exchange.durationMs } : {}),
    ...(exchange.clientProcess ? { clientProcess: exchange.clientProcess } : {}),
    ...(exchange.ruleName !== undefined ? { ruleName: exchange.ruleName } : {}),
  };
  const lazyBody = (bytes: () => Buffer | undefined, headers: Readonly<IncomingHttpHeaders> | undefined) => {
    let done = false;
    let text: Uint8Array | undefined;
    return () => {
      if (!done) {
        text = searchableBody(bytes(), headers, fingerprint);
        done = true;
      }
      return text;
    };
  };
  Object.defineProperties(view, {
    requestBody: { enumerable: true, get: lazyBody(() => exchange.requestBody, exchange.requestHeaders) },
    responseBody: { enumerable: true, get: lazyBody(() => exchange.responseBody, exchange.responseHeaders) },
  });
  return view;
}
