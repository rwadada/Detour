import { createHmac, randomBytes } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

/**
 * Hiding credentials in captured traffic before it leaves Detour's own
 * process, in two strengths:
 *
 * - `redactHeaders` — what `--dump full|file` (issue #15) and capture-time
 *   `Proxy-Authorization` handling (issue #158) have always done: a fixed set
 *   of header values becomes a bare `[REDACTED]`. Its output is unchanged.
 * - `redactHeaderValues` / `redactQuery` / `redactBody` — for output that is
 *   read by a program rather than a person (the planned `detour mcp`): a
 *   wider set of headers, plus URL query values and JSON/form body fields,
 *   become `[REDACTED len=812 fp=3fa9c1d2]`. The fingerprint lets a reader
 *   tell "same token" from "different token" (an expired session versus
 *   another user's) without seeing either, and keeps the structure around
 *   the value (cookie names and attributes, other fields) intact.
 *
 * The fingerprint is a keyed hash (HMAC-SHA256, first 8 hex digits) under a
 * random key made by `createFingerprint`, one per process: within that
 * process equal values get equal fingerprints, but a fingerprint can't be
 * checked against a known token, nor linked across processes.
 */

/** The placeholder a redacted header value is replaced with by `redactHeaders`. Also used by `infra/proxy/pipeline/requestHandler.ts` to redact `Proxy-Authorization` at *capture* time (issue #158). */
export const REDACTED = '[REDACTED]';

/**
 * Header names (lowercase) whose values are replaced with `[REDACTED]` in
 * `full`/`file` dumps, since they routinely carry credentials that
 * shouldn't end up on a terminal or on disk in plaintext.
 */
export const SENSITIVE_HEADER_NAMES: ReadonlySet<string> = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-auth-token',
]);

/**
 * Returns a copy of `headers` with every sensitive header's value replaced
 * by `[REDACTED]` (matched case-insensitively; the header name itself is
 * kept as-is). Multi-value headers (e.g. `set-cookie` as `string[]`) are
 * redacted as a whole rather than per-entry, since a single leaked cookie
 * in the array would defeat the point.
 */
export function redactHeaders(headers: Readonly<IncomingHttpHeaders>): IncomingHttpHeaders {
  const redacted: IncomingHttpHeaders = {};
  for (const [name, value] of Object.entries(headers)) {
    redacted[name] = SENSITIVE_HEADER_NAMES.has(name.toLowerCase()) ? REDACTED : value;
  }
  return redacted;
}

/** Maps a secret to 8 hex digits; equal inputs give equal outputs within one `createFingerprint` instance. */
export type Fingerprint = (value: string) => string;

/**
 * A fingerprint function under `key` — a fresh random 32-byte key unless one
 * is given (tests pass a fixed one). Make one per process and share it, so
 * that every redacted value that process hands out is comparable.
 */
export function createFingerprint(key: Uint8Array = randomBytes(32)): Fingerprint {
  return (value) => createHmac('sha256', key).update(value, 'utf8').digest('hex').slice(0, 8);
}

/** `[REDACTED len=<characters> fp=<fingerprint>]` for `value`. */
export function redactedMarker(value: string, fingerprint: Fingerprint): string {
  return `[REDACTED len=${value.length} fp=${fingerprint(value)}]`;
}

const SENSITIVE_HEADER_PATTERN = /token|secret|session|api-?key|signature|password|credential|jwt|key$|(?:^|-)auth$/i;

/**
 * `SENSITIVE_HEADER_NAMES`, plus any header whose name mentions a token,
 * secret, session, API key, signature, password, credential or JWT, ends in
 * `key` (`ocp-apim-subscription-key`, `x-functions-key`), or is a bare
 * `auth` (`x-auth`). That catches a few harmless ones (`idempotency-key`);
 * those still compare by fingerprint.
 */
export function isSensitiveHeaderName(name: string): boolean {
  return SENSITIVE_HEADER_NAMES.has(name.toLowerCase()) || SENSITIVE_HEADER_PATTERN.test(name);
}

/**
 * Whole names that are secrets on their own in a URL query or a form body —
 * `code` (an OAuth redirect, or the token request that redeems it), `key`,
 * `auth` — compared with case and separators removed. Not applied to JSON
 * fields, where `code` and `key` are far more often an error code or a map
 * key, and hiding those would hide exactly what a failure is about.
 */
const SENSITIVE_PARAM_NAMES: ReadonlySet<string> = new Set(['auth', 'code', 'key']);
/** Parts that make a field name sensitive wherever they appear in it (`access_token`, `client_secret`, `newPassword`). */
const SENSITIVE_FIELD_PARTS = [
  'password',
  'passwd',
  'passphrase',
  'secret',
  'token',
  'signature',
  'apikey',
  'accesskey',
  'privatekey',
  'credential',
  'authorization',
  'cookie',
  'cardnumber',
  'creditcard',
  'sessionid',
  'sessid',
  'jwt',
  'codeverifier',
  'assertion',
];
/** Field names that contain a sensitive part but name no secret (OAuth's `token_type: "Bearer"`). */
const HARMLESS_FIELD_NAMES: ReadonlySet<string> = new Set(['tokentype']);
/** Words that make a field name sensitive only as a whole word, since they're common inside harmless ones (`pin` in `shipping`, `session` in `possession`, `card` in `discard`, `sid` in `inside`). */
const SENSITIVE_FIELD_WORDS: ReadonlySet<string> = new Set([
  'sig',
  'sid',
  'otp',
  'pin',
  'cvv',
  'cvc',
  'pwd',
  'card',
  'session',
]);

/** Splits `refreshToken`, `refresh_token`, `Refresh-Token` alike into lowercase words. */
function fieldWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '');
}

/**
 * Whether a field named `name` holds a secret: a URL query or form body
 * parameter (`'param'`), or a JSON body field (`'json'`, which skips the
 * names in `SENSITIVE_PARAM_NAMES`).
 */
export function isSensitiveFieldName(name: string, where: 'param' | 'json'): boolean {
  const words = fieldWords(name);
  const joined = words.join('');
  if (HARMLESS_FIELD_NAMES.has(joined)) return false;
  return (
    (where === 'param' && SENSITIVE_PARAM_NAMES.has(joined)) ||
    SENSITIVE_FIELD_PARTS.some((part) => joined.includes(part)) ||
    words.some((word) => SENSITIVE_FIELD_WORDS.has(word))
  );
}

/** `name=value; Path=/` → `name=[REDACTED …]; Path=/`: only the value of the first `name=value` pair is a secret. */
function redactSetCookie(cookie: string, fingerprint: Fingerprint): string {
  const semicolon = cookie.indexOf(';');
  const pair = semicolon === -1 ? cookie : cookie.slice(0, semicolon);
  const attributes = semicolon === -1 ? '' : cookie.slice(semicolon);
  return `${redactCookiePair(pair, fingerprint)}${attributes}`;
}

function redactCookiePair(pair: string, fingerprint: Fingerprint): string {
  const eq = pair.indexOf('=');
  if (eq === -1) return redactedMarker(pair.trim(), fingerprint);
  return `${pair.slice(0, eq)}=${redactedMarker(pair.slice(eq + 1).trim(), fingerprint)}`;
}

/** `a=1; b=2` → `a=[REDACTED …]; b=[REDACTED …]`, keeping each cookie's name. */
function redactCookieHeader(value: string, fingerprint: Fingerprint): string {
  return value
    .split(';')
    .map((pair) => pair.trim())
    .filter((pair) => pair !== '')
    .map((pair) => redactCookiePair(pair, fingerprint))
    .join('; ');
}

/** `Bearer abc` → `Bearer [REDACTED …]`: the scheme says what kind of credential it was and isn't itself secret. */
function redactCredentials(value: string, fingerprint: Fingerprint): string {
  const match = /^([A-Za-z][\w!#$%&'*+.^`|~-]*) +(\S.*)$/.exec(value);
  return match ? `${match[1]} ${redactedMarker(match[2]!, fingerprint)}` : redactedMarker(value, fingerprint);
}

function redactHeaderValue(name: string, value: string, fingerprint: Fingerprint): string {
  switch (name.toLowerCase()) {
    case 'cookie':
      return redactCookieHeader(value, fingerprint);
    case 'set-cookie':
      return redactSetCookie(value, fingerprint);
    case 'authorization':
    case 'proxy-authorization':
      return redactCredentials(value, fingerprint);
    default:
      return redactedMarker(value, fingerprint);
  }
}

/** A header map as captured (`IncomingHttpHeaders`) or as sent over the wire. */
type HeaderValues = Record<string, string | string[] | undefined>;

/**
 * Returns a copy of `headers` with the value of every header
 * `isSensitiveHeaderName` picks out replaced by a fingerprinted marker.
 * Each entry of a multi-value header is redacted on its own, so two
 * `set-cookie` lines stay two lines with their names and attributes.
 */
export function redactHeaderValues(headers: Readonly<HeaderValues>, fingerprint: Fingerprint): HeaderValues {
  const redacted: HeaderValues = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined || !isSensitiveHeaderName(name)) {
      redacted[name] = value;
    } else if (Array.isArray(value)) {
      redacted[name] = value.map((entry) => redactHeaderValue(name, entry, fingerprint));
    } else {
      redacted[name] = redactHeaderValue(name, value, fingerprint);
    }
  }
  return redacted;
}

/** `application/x-www-form-urlencoded` decoding of one key or value; the raw text when it isn't valid percent-encoding. */
function decodeFormComponent(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return text;
  }
}

/**
 * `a=1&token=xyz` → `a=1&token=[REDACTED …]`: redacts the value of each
 * sensitive key and leaves every other byte as it was (no re-encoding). The
 * fingerprint is of the decoded value, so a token compares equal whether it
 * arrived in a query, a form body or a header.
 */
function redactFormEncoded(text: string, fingerprint: Fingerprint): string {
  return text
    .split('&')
    .map((part) => {
      const eq = part.indexOf('=');
      if (eq === -1 || !isSensitiveFieldName(decodeFormComponent(part.slice(0, eq)), 'param')) return part;
      return `${part.slice(0, eq)}=${redactedMarker(decodeFormComponent(part.slice(eq + 1)), fingerprint)}`;
    })
    .join('&');
}

/** `url` with the value of every sensitive query parameter replaced by a fingerprinted marker; the rest of the URL is left exactly as it was. */
export function redactQuery(url: string, fingerprint: Fingerprint): string {
  const question = url.indexOf('?');
  if (question === -1) return url;
  const hash = url.indexOf('#', question);
  const end = hash === -1 ? url.length : hash;
  return `${url.slice(0, question + 1)}${redactFormEncoded(url.slice(question + 1, end), fingerprint)}${url.slice(end)}`;
}

/** A copy of a parsed JSON value with every string/number under a sensitive key (at any depth below it) replaced by a marker; `redacted.count` says how many were. */
function redactJsonValue(
  value: unknown,
  underSensitiveKey: boolean,
  fingerprint: Fingerprint,
  redacted: { count: number },
): unknown {
  if (Array.isArray(value)) return value.map((item) => redactJsonValue(item, underSensitiveKey, fingerprint, redacted));
  if (value !== null && typeof value === 'object') {
    // No prototype, so a `__proto__` key in the body is kept as an ordinary field rather than being swallowed by
    // `Object.prototype`'s setter (and dropped from the output).
    const copy = Object.create(null) as Record<string, unknown>;
    for (const [key, child] of Object.entries(value)) {
      copy[key] = redactJsonValue(child, underSensitiveKey || isSensitiveFieldName(key, 'json'), fingerprint, redacted);
    }
    return copy;
  }
  if (underSensitiveKey && (typeof value === 'string' || typeof value === 'number')) {
    redacted.count++;
    return redactedMarker(String(value), fingerprint);
  }
  return value;
}

/** JSON text parsed, tolerating a leading BOM; `ok: false` when it isn't JSON. */
export function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    // A UTF-8 BOM is valid at the start of a JSON body but `JSON.parse` rejects it.
    return { ok: true, value: JSON.parse(text.replace(/^\uFEFF/, '')) };
  } catch {
    return { ok: false };
  }
}

/** `"key": "value"` or `"key": 123` in JSON text, the value's string possibly unterminated (a body cut off by the capture cap). */
const JSON_MEMBER = /"((?:[^"\\]|\\.)*)"(\s*:\s*)("(?:[^"\\]|\\.)*(?:"|$)|-?\d[\d.eE+-]*)/g;

/** The text of a JSON string literal (quotes included, closing one optional) or number, unescaped where it can be. */
function jsonScalarText(literal: string): string {
  if (!literal.startsWith('"')) return literal;
  const closed = literal.length >= 2 && literal.endsWith('"') ? literal : `${literal}"`;
  try {
    return String(JSON.parse(closed));
  } catch {
    return literal.slice(1, closed === literal ? -1 : undefined);
  }
}

/**
 * The fallback for JSON that doesn't parse — most often a body truncated by
 * the capture cap, so its secrets are still there to leak. Redacts the
 * string/number value of every `"sensitive key": …` member it can find in
 * the text, leaving everything else as it was. Unlike the parsed path it
 * doesn't reach the values of an object or array under a sensitive key.
 */
function redactJsonText(text: string, fingerprint: Fingerprint): string {
  return text.replace(JSON_MEMBER, (member, rawKey: string, separator: string, literal: string) => {
    if (!isSensitiveFieldName(jsonScalarText(`"${rawKey}"`), 'json')) return member;
    return `"${rawKey}"${separator}${JSON.stringify(redactedMarker(jsonScalarText(literal), fingerprint))}`;
  });
}

function isJsonType(contentType: string | undefined, text: string): boolean {
  if (contentType !== undefined) return /[/+]json\b/i.test(contentType);
  return /^\s*[{[]/.test(text);
}

/**
 * `text` (a decoded request or response body) with the values of sensitive
 * fields replaced by fingerprinted markers — for a JSON body (by
 * `contentType`, or by its first character when there's no content type) and
 * an `application/x-www-form-urlencoded` one. Anything else comes back
 * unchanged. A JSON body that doesn't parse (cut off by the capture cap,
 * say) gets a best-effort pass over its text instead — see `redactJsonText`.
 *
 * A JSON body with nothing to redact comes back exactly as it was; one with
 * something redacted is re-serialized (compact), which also normalizes
 * numbers beyond `Number`'s precision elsewhere in it.
 */
export function redactBody(text: string, contentType: string | undefined, fingerprint: Fingerprint): string {
  if (contentType !== undefined && /application\/x-www-form-urlencoded/i.test(contentType)) {
    return redactFormEncoded(text, fingerprint);
  }
  if (!isJsonType(contentType, text)) return text;
  const parsed = parseJson(text);
  if (!parsed.ok) return redactJsonText(text, fingerprint);
  const redacted = { count: 0 };
  const result = redactJsonValue(parsed.value, false, fingerprint, redacted);
  return redacted.count === 0 ? text : JSON.stringify(result);
}
