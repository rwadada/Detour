import zlib from 'node:zlib';
import type { IncomingHttpHeaders } from 'node:http';
import { isMultipartType, joinMultipart, multipartBoundary, parseMultipart } from './multipart';

/**
 * Turning a captured body (raw bytes, still `Content-Encoding`-compressed as
 * they crossed the wire, and possibly cut off by the capture cap) into text a
 * program can read — the server-side counterpart of the dashboard's
 * `decodeCapturedBodyAsync` (web/src/shared/lib/utils.ts), for `detour mcp`.
 */

export type BodyKind = 'json' | 'text' | 'form' | 'multipart' | 'binary' | 'grpc';

export interface DecodedBody {
  kind: BodyKind;
  /** The body as text; absent for `binary` and `grpc`. */
  text?: string;
  /** Why the body could not be decoded (an unknown or broken `Content-Encoding`); `kind` is then `binary`. */
  decodeError?: string;
}

/** A decompressed body is never allowed to grow past this, whatever the compressed size: a small gzip bomb must not take the process down. */
export const MAX_DECODED_BODY_BYTES = 4 * 1024 * 1024;

type Header = string | string[] | undefined;

function headerText(value: Header): string | undefined {
  return Array.isArray(value) ? value.join(', ') : value;
}

/** A header that should come once (Content-Type): its first value when it came more than once. */
export function firstHeader(value: Header): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Reverses one coding. The capture cap often cuts a compressed body short, so
 * each decoder flushes what it has instead of failing on a stream that never
 * ended; what comes back is then the start of the body.
 */
function decodeOne(coding: string, input: Buffer): Buffer {
  const sync = { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: MAX_DECODED_BODY_BYTES };
  switch (coding) {
    case 'gzip':
    case 'x-gzip':
      return zlib.gunzipSync(input, sync);
    case 'deflate':
      // Servers send both zlib-wrapped (what RFC 9110 means) and raw deflate.
      try {
        return zlib.inflateSync(input, sync);
      } catch {
        return zlib.inflateRawSync(input, sync);
      }
    case 'br':
      return zlib.brotliDecompressSync(input, {
        finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH,
        maxOutputLength: MAX_DECODED_BODY_BYTES,
      });
    case 'identity':
      return input;
    default:
      throw new Error(`unsupported Content-Encoding "${coding}"`);
  }
}

/** `bytes` with every coding in `contentEncoding` reversed, last-applied first. */
export function decompressBody(bytes: Buffer, contentEncoding: string | undefined): Buffer {
  if (!contentEncoding) return bytes;
  const codings = contentEncoding
    .split(',')
    .map((c) => c.trim().toLowerCase())
    .filter((c) => c !== '');
  return codings.reduceRight((body, coding) => decodeOne(coding, body), bytes);
}

/**
 * `bytes` as UTF-8, or `undefined` when they aren't. A body cut off by the
 * capture cap can end part-way through a character, so up to three trailing
 * bytes are let go before giving up — unless `cutOff` is false (bytes known
 * to be whole, such as a part followed by another).
 */
export function utf8Text(bytes: Buffer, cutOff = true): string | undefined {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (let drop = 0; drop <= Math.min(cutOff ? 3 : 0, bytes.length); drop++) {
    try {
      return decoder.decode(bytes.subarray(0, bytes.length - drop));
    } catch {
      // try again with one byte fewer
    }
  }
  return undefined;
}

/** Text that is mostly control characters is binary that happens to be valid UTF-8 (a protobuf, an image header). */
function looksLikeText(text: string): boolean {
  const controls = text.match(/[\u0000-\u0008\u000E-\u001F]/g)?.length ?? 0; // eslint-disable-line no-control-regex -- counting control characters is the point
  return controls <= text.length / 100;
}

/** The media type of a Content-Type (`multipart/related`), lowercase, without its parameters — a `type="application/json"` parameter must not make a multipart body JSON. */
export function mediaType(contentType: string): string {
  return contentType.split(';')[0]!.trim().toLowerCase();
}

/** Whether a media type (as `mediaType` gives it) is JSON: `application/json`, `+json` types, and newline-delimited JSON (`application/x-ndjson`, `application/jsonl`). */
export function isJsonMediaType(type: string): boolean {
  return /[/+](?:x-)?(?:nd)?json(?:l|-seq)?\b/.test(type);
}

function kindFromContentType(contentType: string | undefined): BodyKind | undefined {
  if (contentType === undefined) return undefined;
  const type = mediaType(contentType);
  if (type.startsWith('application/grpc')) return 'grpc';
  if (isJsonMediaType(type)) return 'json';
  if (isMultipartType(type)) return 'multipart';
  if (type.includes('application/x-www-form-urlencoded')) return 'form';
  if (type.startsWith('text/') || /[/+]xml\b|javascript|ecmascript|graphql|yaml/.test(type)) return 'text';
  return undefined;
}

/** Decodes a captured body for reading, by its message's `Content-Encoding` and `Content-Type`. */
export function decodeBody(bytes: Buffer, headers: Readonly<IncomingHttpHeaders> | undefined): DecodedBody {
  let plain: Buffer;
  try {
    plain = decompressBody(bytes, headerText(headers?.['content-encoding']));
  } catch (err) {
    return { kind: 'binary', decodeError: err instanceof Error ? err.message : String(err) };
  }
  const contentType = firstHeader(headers?.['content-type']);
  const declared = kindFromContentType(contentType);
  if (declared === 'grpc') return { kind: 'grpc' };
  if (declared === 'multipart') {
    const text = multipartText(plain, multipartBoundary(contentType));
    if (text !== undefined) return { kind: 'multipart', text };
  }
  const text = utf8Text(plain);
  if (text === undefined || (declared === undefined && !looksLikeText(text))) return { kind: 'binary' };
  if (declared !== undefined) return { kind: declared, text };
  return { kind: /^\s*[{[]/.test(text) ? 'json' : 'text', text };
}

/** What a part that isn't text (an uploaded image, say) is shown as in place of its bytes. */
export function binaryPartPlaceholder(size: number): string {
  return `[binary, ${size} bytes]`;
}

/** Whether `text` is exactly what `binaryPartPlaceholder` makes. */
export function isBinaryPartPlaceholder(text: string): boolean {
  return /^\[binary, \d+ bytes\]$/.test(text);
}

/**
 * A multipart body as text with each part that isn't text replaced by
 * `binaryPartPlaceholder`, so the form fields of an upload stay readable
 * next to its file. `undefined` when the body doesn't split on `boundary`.
 */
function multipartText(bytes: Buffer, boundary: string | undefined): string | undefined {
  if (boundary === undefined) return undefined;
  // latin1 maps each byte to one character, so the split can't be thrown off by bytes that aren't UTF-8.
  const pieces = parseMultipart(bytes.toString('latin1'), boundary);
  if (pieces === undefined) return undefined;
  const utf8 = (latin1: string) => Buffer.from(latin1, 'latin1').toString('utf8');
  return joinMultipart(
    pieces.map((piece, index) => {
      if (piece.type !== 'part') return { ...piece, text: utf8(piece.text) };
      const body = Buffer.from(piece.body, 'latin1');
      // Only the last part of a body with no closing delimiter can have been cut off mid-character.
      const text = utf8Text(body, index === pieces.length - 1);
      return {
        ...piece,
        lead: utf8(piece.lead),
        headers: utf8(piece.headers),
        gap: utf8(piece.gap),
        body: text !== undefined && looksLikeText(text) ? text : binaryPartPlaceholder(body.length),
      };
    }),
  );
}
