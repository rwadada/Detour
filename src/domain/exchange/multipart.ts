/**
 * Splitting a `multipart/*` body (RFC 2046; `multipart/form-data` is RFC
 * 7578) into its parts without losing a byte, so a caller can rewrite some
 * parts and join the pieces back into the same body. Used on two kinds of
 * string: the body read as latin1 (one character per byte, so binary parts
 * survive) by `bodyText.ts`, and the decoded UTF-8 text by `redaction.ts`.
 *
 * Tolerant of what capture produces: a body cut off by the capture cap has
 * no closing delimiter and may end inside a part's headers or body; that
 * last part is still returned, with what there is of it.
 */

/** One part: everything after its delimiter, up to the line break before the next delimiter. */
export interface MultipartPart {
  type: 'part';
  /** The rest of the delimiter line (transport padding) and its line break. */
  lead: string;
  /** The header lines, without the blank line that ends them. */
  headers: string;
  /** The blank line between the headers and the body (`''` when the body was cut off inside the headers). */
  gap: string;
  body: string;
}

/** Text around the parts: a delimiter line (fixed by the boundary), or the preamble / epilogue (anything at all). */
export interface MultipartFiller {
  type: 'delimiter' | 'preamble' | 'epilogue';
  text: string;
}

export type MultipartPiece = MultipartPart | MultipartFiller;

/** The `boundary` parameter of a `multipart/*` Content-Type, quoted or not; `undefined` when it has none. */
export function multipartBoundary(contentType: string | undefined): string | undefined {
  if (contentType === undefined || !/^\s*multipart\//i.test(contentType)) return undefined;
  const boundary = headerParam(contentType, 'boundary');
  return boundary === undefined || boundary === '' ? undefined : boundary;
}

/**
 * The parameters of a header value (`form-data; name="a"; filename=b`), read
 * one after another from the first `;`, so text inside a quoted value
 * (`title="x; name=y"`) is never taken for a parameter of its own. Names are
 * lowercase; quoted values come unescaped.
 */
function headerParams(value: string): Array<[name: string, value: string]> {
  const params: Array<[string, string]> = [];
  const param = /;\s*([^\s=;"]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s;"]*))/y;
  let index = nextSemicolon(value, 0);
  while (index !== -1) {
    param.lastIndex = index;
    const match = param.exec(value);
    if (match) {
      params.push([match[1]!.toLowerCase(), match[2]?.replace(/\\(.)/g, '$1') ?? match[3]!]);
      index = nextSemicolon(value, param.lastIndex);
    } else {
      // A parameter with no value: skip to the next `;` that isn't inside quotes.
      index = nextSemicolon(value, index + 1);
    }
  }
  return params;
}

/** The index of the next `;` at or after `from` outside a quoted string; -1 when there is none. */
function nextSemicolon(value: string, from: number): number {
  let quoted = false;
  for (let i = from; i < value.length; i++) {
    const ch = value[i];
    if (quoted && ch === '\\') i++;
    else if (ch === '"') quoted = !quoted;
    else if (ch === ';' && !quoted) return i;
  }
  return -1;
}

/** The first parameter called `name` (case-insensitive) of a header value. */
function headerParam(value: string, name: string): string | undefined {
  const lower = name.toLowerCase();
  return headerParams(value).find(([key]) => key === lower)?.[1];
}

/** Whether `contentType` names a multipart body. */
export function isMultipartType(contentType: string | undefined): boolean {
  return contentType !== undefined && /^\s*multipart\//i.test(contentType);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `rest` (what follows a delimiter) as a part: the end of the delimiter line, the headers, the blank line, the body. */
function splitPart(rest: string): MultipartPart {
  const lead = /^[ \t]*(?:\r?\n|$)/.exec(rest)?.[0] ?? '';
  const afterLead = rest.slice(lead.length);
  // No header lines at all: the blank line comes straight after the delimiter line.
  const empty = /^\r?\n/.exec(afterLead);
  if (empty) return { type: 'part', lead, headers: '', gap: empty[0], body: afterLead.slice(empty[0].length) };
  const gap = /\r?\n\r?\n/.exec(afterLead);
  if (!gap) return { type: 'part', lead, headers: afterLead, gap: '', body: '' };
  return {
    type: 'part',
    lead,
    headers: afterLead.slice(0, gap.index),
    gap: gap[0],
    body: afterLead.slice(gap.index + gap[0].length),
  };
}

/**
 * `text` cut into pieces that join back into exactly `text`; `undefined`
 * when not one delimiter line for `boundary` is in it. A delimiter counts
 * only at the start of the text or of a line, as the RFC has it.
 */
export function parseMultipart(text: string, boundary: string): MultipartPiece[] | undefined {
  // Only a whole delimiter line: `--frontier2` is not a delimiter for `frontier`.
  const delimiter = new RegExp(`(?:^|\\r?\\n)--${escapeRegExp(boundary)}(--)?(?=[ \\t]*(?:\\r?\\n|$))`, 'g');
  const pieces: MultipartPiece[] = [];
  let position = 0;
  let closed = false;
  for (const match of text.matchAll(delimiter)) {
    const start = match.index;
    const before = text.slice(position, start);
    if (pieces.length === 0) {
      if (before !== '') pieces.push({ type: 'preamble', text: before });
    } else {
      pieces.push(splitPart(before));
    }
    pieces.push({ type: 'delimiter', text: match[0] });
    position = start + match[0].length;
    if (match[1] !== undefined) {
      closed = true;
      break;
    }
  }
  if (pieces.length === 0) return undefined;
  const rest = text.slice(position);
  if (closed) {
    if (rest !== '') pieces.push({ type: 'epilogue', text: rest });
  } else if (rest !== '') {
    // Cut off before the closing delimiter: the last part is whatever was captured of it.
    pieces.push(splitPart(rest));
  }
  return pieces;
}

/** The pieces joined back into a body. */
export function joinMultipart(pieces: readonly MultipartPiece[]): string {
  return pieces
    .map((piece) => (piece.type === 'part' ? `${piece.lead}${piece.headers}${piece.gap}${piece.body}` : piece.text))
    .join('');
}

/** One header line of a part. */
export interface PartHeader {
  name: string;
  value: string;
}

/** The header lines of a part (folded continuation lines joined to the line before). */
export function partHeaders(headers: string): PartHeader[] {
  const result: PartHeader[] = [];
  for (const line of headers.split(/\r?\n/)) {
    if (/^[ \t]/.test(line) && result.length > 0) {
      result[result.length - 1]!.value += ` ${line.trim()}`;
      continue;
    }
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    result.push({ name: line.slice(0, colon).trim().toLowerCase(), value: line.slice(colon + 1).trim() });
  }
  return result;
}

/** `UTF-8''client%5Fsecret` (RFC 8187) → `client_secret`; the text after the language tag as it is when it doesn't decode. */
function decodeExtendedValue(value: string): string {
  const encoded = value.slice(value.indexOf("'", value.indexOf("'") + 1) + 1);
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

/**
 * A parameter (`name`, `filename`) of a Content-Disposition value, quoted or
 * not, or its extended form (`name*=UTF-8''…`) decoded when that is all
 * there is.
 */
export function dispositionParam(disposition: string, param: string): string | undefined {
  const plain = headerParam(disposition, param);
  if (plain !== undefined) return plain;
  const extended = headerParam(disposition, `${param}*`);
  return extended === undefined ? undefined : decodeExtendedValue(extended);
}
