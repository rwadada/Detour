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

/**
 * A filter's view of exchanges, as `detour mcp` shows them with redaction on:
 * the URL's sensitive query values, credential headers and sensitive body
 * fields replaced by markers, and bodies it withholds — or can't show as text
 * at all (binary, gRPC) — left empty, so no body term matches them. Headers
 * and bodies are redacted only when a term reads them, and each headers
 * object and captured body only once per view maker: a search re-run over the
 * live backlog finds them done.
 *
 * The markers carry `fingerprint`'s `fp=`, which need not be the one an agent
 * is shown, so a search can't be matched on an `fp` value.
 */
export function createRedactedFilterView(fingerprint: Fingerprint): (exchange: CapturedExchange) => FilterableExchange {
  const headerViews = new WeakMap<object, Record<string, string | string[] | undefined>>();
  const bodyViews = new WeakMap<Buffer, Uint8Array>();
  const headersOf = (headers: Readonly<IncomingHttpHeaders>) => {
    let view = headerViews.get(headers);
    if (view === undefined) {
      view = redactedHeaders(headers, fingerprint);
      headerViews.set(headers, view);
    }
    return view;
  };
  const bodyOf = (bytes: Buffer | undefined, headers: Readonly<IncomingHttpHeaders> | undefined) => {
    if (bytes === undefined) return undefined;
    let view = bodyViews.get(bytes);
    if (view === undefined) {
      view = Buffer.from(redactedBodyText(bytes, headers, fingerprint).text ?? '', 'utf8');
      bodyViews.set(bytes, view);
    }
    return view;
  };
  return (exchange) => {
    const view = {
      url: redactQuery(exchange.url, fingerprint),
      host: exchange.host,
      method: exchange.method,
      protocol: exchange.protocol,
      statusCode: exchange.statusCode,
      passthrough: exchange.passthrough,
      responseBodySize: exchange.responseBodySize,
      durationMs: exchange.durationMs,
      clientProcess: exchange.clientProcess,
      ruleName: exchange.ruleName,
    } as FilterableExchange;
    Object.defineProperties(view, {
      requestHeaders: { enumerable: true, get: () => headersOf(exchange.requestHeaders) },
      responseHeaders: {
        enumerable: true,
        get: () => (exchange.responseHeaders ? headersOf(exchange.responseHeaders) : undefined),
      },
      requestBody: { enumerable: true, get: () => bodyOf(exchange.requestBody, exchange.requestHeaders) },
      responseBody: { enumerable: true, get: () => bodyOf(exchange.responseBody, exchange.responseHeaders) },
    });
    return view;
  };
}
