import { createHmac, randomBytes } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import {
  dispositionParam,
  isMultipartType,
  joinMultipart,
  multipartBoundary,
  parseMultipart,
  partHeaders,
  type MultipartPart,
  type MultipartPiece,
} from './multipart';
import { isBinaryPartPlaceholder, isJsonMediaType, mediaType } from './bodyText';

/**
 * Hiding credentials in captured traffic before it leaves Detour's own
 * process, in two strengths:
 *
 * - `redactHeaders` — what `--dump full|file` (issue #15) and capture-time
 *   `Proxy-Authorization` handling (issue #158) have always done: a fixed set
 *   of header values becomes a bare `[REDACTED]`. Its output is unchanged.
 * - `redactHeaderValues` / `redactQuery` / `redactBody` — for output that is
 *   read by a program rather than a person (`detour mcp`): a wider set of
 *   headers, plus URL query values and the fields of JSON, form, multipart
 *   and event-stream bodies, become `[REDACTED len=812 fp=3fa9c1d2]`. Text
 *   with no field names to go by (plain text, HTML, XML, an uploaded file)
 *   is withheld instead of shown. The fingerprint lets a reader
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

/** `[WITHHELD len=<characters> fp=<fingerprint>]` for text left out because there are no field names in it to go by. */
export function withheldMarker(value: string, fingerprint: Fingerprint): string {
  return `[WITHHELD len=${value.length} fp=${fingerprint(value)}]`;
}

/** The text of a JSON string literal (quotes included, closing one optional), unescaped where it can be; any other token as it is. */
function jsonTokenText(token: string): string {
  if (!token.startsWith('"')) return token;
  for (const literal of [token, `${token}"`]) {
    try {
      return String(JSON.parse(literal));
    } catch {
      // not a whole string literal yet
    }
  }
  return token.slice(1).replace(/"$/, '');
}

/** A string literal (its closing quote optional, as in a body cut off mid-string), or a run of anything that isn't JSON punctuation or space. */
const JSON_TOKEN = /"(?:[^"\\]|\\[\s\S])*(?:"|\\?$)|[^\s{}[\],:"]+/y;
const JSON_WORDS = ['true', 'false', 'null'];
const JSON_NUMBER = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const JSON_NUMBER_START = /^-?\d*(?:\.\d*)?(?:[eE][+-]?\d*)?$/;

/** A whole JSON number or literal, or (`atEnd`, for a body cut off by the capture cap) the start of one. */
function isJsonLiteral(token: string, atEnd: boolean): boolean {
  if (JSON_WORDS.includes(token) || JSON_NUMBER.test(token)) return true;
  return atEnd && (JSON_NUMBER_START.test(token) || JSON_WORDS.some((word) => word.startsWith(token)));
}

/** What an object or array expects next: a member name, the colon after it, a value, or a comma / its closer. */
type ScanExpect = 'key' | 'colon' | 'value' | 'next';

/** An object or array the scanner is inside. */
interface ScanFrame {
  object: boolean;
  /** Under a sensitive key, so every value in it is a secret. */
  sensitive: boolean;
  expect: ScanExpect;
  /** Nothing read in it yet, so it may close straight away. */
  empty: boolean;
  /** (Objects) the member being read has a sensitive name. */
  keySensitive: boolean;
}

/** One pass of `redactJsonText`: where it is in the text, what it has written, and the containers it is inside. */
class JsonScan {
  private readonly stack: ScanFrame[] = [];
  out = '';

  constructor(
    private readonly text: string,
    private readonly fingerprint: Fingerprint,
  ) {}

  private get top(): ScanFrame | undefined {
    return this.stack.at(-1);
  }

  /** At a place a value may start: the top level (where newline-delimited values follow one another), or after `[`, `,` or `:`. */
  private atValue(): boolean {
    const top = this.top;
    return top === undefined || top.expect === 'value';
  }

  private valueSensitive(): boolean {
    const top = this.top;
    return top !== undefined && (top.sensitive || (top.object && top.keySensitive));
  }

  /** A value just ended in the current container. */
  private valueDone(): void {
    const top = this.top;
    if (top) {
      top.expect = 'next';
      top.empty = false;
    }
  }

  /** Reads one punctuation character; `false` when JSON can't have it there. */
  private punctuation(ch: string): boolean {
    const top = this.top;
    if (ch === '{' || ch === '[') {
      if (!this.atValue()) return false;
      const object = ch === '{';
      this.stack.push({
        object,
        sensitive: this.valueSensitive(),
        expect: object ? 'key' : 'value',
        empty: true,
        keySensitive: false,
      });
      return true;
    }
    if (ch === '}' || ch === ']') {
      if (top === undefined || top.object !== (ch === '}') || !(top.expect === 'next' || top.empty)) return false;
      this.stack.pop();
      this.valueDone();
      return true;
    }
    if (ch === ',') {
      if (top?.expect !== 'next') return false;
      top.expect = top.object ? 'key' : 'value';
      top.keySensitive = false;
      return true;
    }
    // ':'
    if (top?.expect !== 'colon') return false;
    top.expect = 'value';
    return true;
  }

  /** Reads one string or bare token starting at `start`; `false` when JSON can't have it there. */
  private token(token: string, atEnd: boolean): boolean {
    const top = this.top;
    const isString = token.startsWith('"');
    if (top?.object && top.expect === 'key') {
      if (!isString) return false;
      top.keySensitive = isSensitiveFieldName(jsonTokenText(token), 'json');
      top.expect = 'colon';
      top.empty = false;
      this.out += token;
      return true;
    }
    if (!this.atValue()) return false;
    if (!isString && !isJsonLiteral(token, atEnd)) return false;
    this.out +=
      this.valueSensitive() && !JSON_WORDS.includes(token)
        ? JSON.stringify(redactedMarker(jsonTokenText(token), this.fingerprint))
        : token;
    this.valueDone();
    return true;
  }

  /** The whole text redacted, or `undefined` as soon as it turns out not to be JSON. */
  run(): string | undefined {
    const { text } = this;
    let i = 0;
    while (i < text.length) {
      const ch = text[i]!;
      if ('{}[],:'.includes(ch)) {
        if (!this.punctuation(ch)) return undefined;
        this.out += ch;
        i++;
      } else if (/\s/.test(ch)) {
        this.out += ch;
        i++;
      } else {
        JSON_TOKEN.lastIndex = i;
        const token = JSON_TOKEN.exec(text)?.[0];
        if (token === undefined) return undefined;
        i += token.length;
        if (!this.token(token, i === text.length)) return undefined;
      }
    }
    return this.out;
  }
}

/**
 * The fallback for JSON that doesn't parse: a body cut off by the capture
 * cap (its secrets are still there to leak), or newline-delimited JSON.
 * Walks the text keeping track of which object member it is in, and
 * replaces every string or number under a sensitive name — at any depth
 * below it, as the parsed path does — leaving every other character as it
 * was. `undefined` when the text isn't JSON values (cut off or not) after
 * all, such as a log line that happens to start with `[`.
 */
function redactJsonText(text: string, fingerprint: Fingerprint): string | undefined {
  return new JsonScan(text, fingerprint).run();
}

/**
 * JSON text with the values of sensitive fields replaced. JSON with nothing
 * to redact comes back exactly as it was; JSON with something redacted is
 * re-serialized (compact), which also normalizes numbers beyond `Number`'s
 * precision elsewhere in it. Text that doesn't parse goes through
 * `redactJsonText`, and is withheld when that finds it isn't JSON after all
 * (an error page sent as JSON).
 */
function redactJson(text: string, fingerprint: Fingerprint): RedactedBody {
  const parsed = parseJson(text);
  if (!parsed.ok) {
    const scanned = redactJsonText(text, fingerprint);
    return scanned === undefined ? { withheld: true } : { text: scanned };
  }
  const redacted = { count: 0 };
  const result = redactJsonValue(parsed.value, false, fingerprint, redacted);
  return { text: redacted.count === 0 ? text : JSON.stringify(result) };
}

/** Text that opens with an object or an array (after a byte order mark or spaces). */
function startsLikeJson(text: string): boolean {
  return /^\s*[{[]/.test(text);
}

/** `redactJson`'s text, or `whenWithheld` when it withholds. */
function redactJsonOr(text: string, fingerprint: Fingerprint, whenWithheld: string): string {
  const result = redactJson(text, fingerprint);
  return 'text' in result ? result.text : whenWithheld;
}

/** An HTTP header name (RFC 9110 `token`). */
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/** Header lines of a multipart part, the value of each sensitive one replaced, folded continuation lines included. */
function redactPartHeaderLines(headers: string, fingerprint: Fingerprint): string {
  let inSensitive = false;
  return headers
    .split(/(\r?\n)/)
    .map((line, index) => {
      if (index % 2 === 1) return line;
      const space = /^[ \t]*/.exec(line)![0];
      if (space !== '') {
        // A folded continuation of the header above it.
        return inSensitive && line.length > space.length
          ? `${space}${redactedMarker(line.slice(space.length), fingerprint)}`
          : line;
      }
      const colon = line.indexOf(':');
      const name = colon === -1 ? '' : line.slice(0, colon);
      // A line that isn't a header (in a part cut off before its blank line, it may be the value) is not shown.
      if (!HEADER_NAME.test(name)) {
        inSensitive = true;
        return line === '' ? line : withheldMarker(line, fingerprint);
      }
      inSensitive = isSensitiveHeaderName(name);
      if (!inSensitive) return line;
      const value = line.slice(colon + 1);
      const gap = /^[ \t]*/.exec(value)![0];
      return `${line.slice(0, colon + 1)}${gap}${redactedMarker(value.slice(gap.length), fingerprint)}`;
    })
    .join('');
}

/**
 * The body of one part of a multipart body:
 *
 * - a part whose name is sensitive (by the form rules) → fingerprinted marker;
 * - a plain form field (a name, no file name, no Content-Type other than
 *   `text/plain`) → shown, like the value of a non-sensitive form parameter,
 *   with JSON in it redacted by the JSON rules;
 * - anything else (an uploaded file, a part with its own Content-Type) → as
 *   `redactBody` would treat a body of that type, and withheld when it
 *   can't be redacted field by field.
 *
 * A binary part arrives as `bodyText`'s `[binary, N bytes]`, which shows
 * nothing and is kept as it is.
 */
function redactPartBody(part: MultipartPart, fingerprint: Fingerprint): string {
  if (part.body === '' || isBinaryPartPlaceholder(part.body)) return part.body;
  const headers = partHeaders(part.headers);
  const header = (name: string) => headers.find((h) => h.name === name)?.value;
  const disposition = header('content-disposition') ?? '';
  const name = dispositionParam(disposition, 'name');
  const isFile = dispositionParam(disposition, 'filename') !== undefined;
  const type = header('content-type');
  if (name !== undefined && isSensitiveFieldName(name, 'param')) return redactedMarker(part.body, fingerprint);
  if (name !== undefined && !isFile && (type === undefined || mediaType(type) === 'text/plain')) {
    return startsLikeJson(part.body)
      ? redactJsonOr(part.body, fingerprint, withheldMarker(part.body, fingerprint))
      : part.body;
  }
  const inner = redactBody(part.body, type ?? 'application/octet-stream', fingerprint);
  return 'text' in inner ? inner.text : withheldMarker(part.body, fingerprint);
}

/** A multipart body part by part (see `redactPartBody`); withheld when it doesn't split on its boundary. */
function redactMultipart(text: string, contentType: string, fingerprint: Fingerprint): RedactedBody {
  const boundary = multipartBoundary(contentType);
  const pieces = boundary === undefined ? undefined : parseMultipart(text, boundary);
  if (pieces === undefined) return { withheld: true };
  const redacted = pieces.map((piece): MultipartPiece => {
    switch (piece.type) {
      case 'delimiter':
        return piece;
      case 'part':
        // With no blank line after its headers, a part that isn't the last (cut off) one is malformed: what reads as
        // its headers may be its value, so none of it is shown.
        if (piece.gap === '' && piece !== pieces.at(-1)) {
          return { ...piece, headers: piece.headers === '' ? '' : withheldMarker(piece.headers, fingerprint) };
        }
        return {
          ...piece,
          headers: redactPartHeaderLines(piece.headers, fingerprint),
          body: redactPartBody(piece, fingerprint),
        };
      default:
        // The preamble and epilogue are free text that clients leave empty; there's nothing in them to go by.
        return { ...piece, text: piece.text.trim() === '' ? piece.text : withheldMarker(piece.text, fingerprint) };
    }
  });
  return { text: joinMultipart(redacted) };
}

/** SSE fields that carry no payload: the event type and the reconnection delay. */
const EVENT_STREAM_PLAIN_FIELDS: ReadonlySet<string> = new Set(['event', 'retry']);
/** Every field an event stream has. */
const EVENT_STREAM_FIELDS: ReadonlySet<string> = new Set([...EVENT_STREAM_PLAIN_FIELDS, 'id', 'data']);

/** One line of an event stream split into its field name, the text up to its value (`data: `) and the value. */
function eventField(line: string): { field: string; prefix: string; value: string } {
  const colon = line.indexOf(':');
  if (colon === -1) return { field: line, prefix: line, value: '' };
  const prefix = line.slice(0, line[colon + 1] === ' ' ? colon + 2 : colon + 1);
  return { field: line.slice(0, colon), prefix, value: line.slice(prefix.length) };
}

function isDataLine(line: string): boolean {
  return eventField(line).field === 'data';
}

/** Lines put back together with the line breaks that were between them. */
function joinLines(lines: readonly string[], breaks: readonly string[]): string {
  return lines.map((line, index) => (index === 0 ? line : `${breaks[index - 1]}${line}`)).join('');
}

/** One line that isn't `data:` (see `redactEventStream`). */
function redactEventLine(line: string, fingerprint: Fingerprint): string {
  const { field, prefix, value } = eventField(line);
  // A field name alone (a field with an empty value), or a line of something that isn't an event stream at all.
  if (line.indexOf(':') === -1)
    return line === '' || EVENT_STREAM_FIELDS.has(line) ? line : withheldMarker(line, fingerprint);
  if (value === '' || EVENT_STREAM_PLAIN_FIELDS.has(field)) return line;
  // A counter is the usual event id; anything else (a token, a cursor) may carry something.
  if (field === 'id') return /^\d+$/.test(value) ? line : `${prefix}${redactedMarker(value, fingerprint)}`;
  return `${prefix}${withheldMarker(value, fingerprint)}`;
}

/**
 * The consecutive `data:` lines of one event. Their values joined by line
 * breaks are the event's data, so JSON spread over several lines is read as
 * one value: kept as it was when nothing in it is sensitive, written back
 * (one `data:` line per line of the result) when something is redacted, and
 * withheld line by line when it isn't JSON.
 */
function redactDataLines(lines: readonly string[], breaks: readonly string[], fingerprint: Fingerprint): string {
  const fields = lines.map(eventField);
  const data = fields.map((f) => f.value).join('\n');
  if (data.trim() === '') return joinLines(lines, breaks);
  const result: RedactedBody = startsLikeJson(data) ? redactJson(data, fingerprint) : { withheld: true };
  if ('text' in result) {
    if (result.text === data) return joinLines(lines, breaks);
    const prefix = fields[0]!.prefix;
    return result.text
      .split('\n')
      .map((line) => `${prefix}${line}`)
      .join(breaks[0] ?? '\n');
  }
  return joinLines(
    fields.map((f, index) => (f.value === '' ? lines[index]! : `${f.prefix}${withheldMarker(f.value, fingerprint)}`)),
    breaks,
  );
}

/**
 * A `text/event-stream` body: the data of each event (its `data:` lines
 * together) is redacted by the JSON rules when it is JSON — the usual case,
 * streamed API responses — and withheld otherwise; `event:`, `retry:` and
 * numeric `id:` values are kept, other ids are redacted; any other line
 * (comments, text that isn't an event stream) is withheld.
 */
function redactEventStream(text: string, fingerprint: Fingerprint): string {
  const pieces = text.split(/(\r\n|\r|\n)/);
  const lines = pieces.filter((_, index) => index % 2 === 0);
  const breaks = pieces.filter((_, index) => index % 2 === 1);
  let out = '';
  let index = 0;
  while (index < lines.length) {
    let end = index + 1;
    if (isDataLine(lines[index]!)) {
      while (end < lines.length && isDataLine(lines[end]!)) end++;
      out += redactDataLines(lines.slice(index, end), breaks.slice(index, end - 1), fingerprint);
    } else {
      out += redactEventLine(lines[index]!, fingerprint);
    }
    out += breaks[end - 1] ?? '';
    index = end;
  }
  return out;
}

function isJsonType(contentType: string | undefined, text: string): boolean {
  if (contentType !== undefined) return isJsonMediaType(mediaType(contentType));
  return startsLikeJson(text);
}

/** What `redactBody` makes of a body: its text with secrets replaced, or `withheld` when it can't tell secrets from the rest. */
export type RedactedBody = { text: string } | { withheld: true };

/**
 * `text` (a decoded request or response body) with the values of sensitive
 * fields replaced by fingerprinted markers, by `contentType`:
 *
 * - JSON (by type, or by its first character when there's no type) — see
 *   `redactJson`; also JSON sent under some other type (`text/plain`);
 * - `application/x-www-form-urlencoded` — by the URL query rules;
 * - `multipart/*` — part by part (see `redactPartBody`);
 * - `text/event-stream` — line by line (see `redactEventStream`).
 *
 * Anything else (plain text, HTML, XML, YAML…) has no field names to go by,
 * so it is withheld rather than shown with whatever secrets it holds.
 */
export function redactBody(text: string, contentType: string | undefined, fingerprint: Fingerprint): RedactedBody {
  if (text.trim() === '') return { text };
  const type = contentType === undefined ? undefined : mediaType(contentType);
  if (type === 'application/x-www-form-urlencoded') return { text: redactFormEncoded(text, fingerprint) };
  if (isMultipartType(type)) return redactMultipart(text, contentType!, fingerprint);
  if (type === 'text/event-stream') return { text: redactEventStream(text, fingerprint) };
  if (isJsonType(contentType, text)) return redactJson(text, fingerprint);
  // JSON sent under some vaguer type (text/plain) still has field names to go by; anything else doesn't.
  if (startsLikeJson(text) && parseJson(text).ok) return redactJson(text, fingerprint);
  return { withheld: true };
}
