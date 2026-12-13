/**
 * The pieces of "how do these two exchanges differ" — for `detour mcp`'s
 * `compare_exchanges`, which lines up a request that worked against one that
 * didn't so the difference can be read without reading both in full.
 *
 * Everything here works on what it's given: the caller redacts first (see
 * `redaction.ts`), so a credential compares as its fingerprinted marker —
 * "the same token" or "a different token" — and never appears in a diff.
 */

type HeaderValue = string | string[] | undefined;
type HeaderMap = Readonly<Record<string, HeaderValue>>;

/** Longest value a diff entry carries before it is cut, so one huge header or JSON string can't swamp the result. */
export const MAX_DIFF_VALUE_CHARS = 200;
/** Most entries a JSON body diff lists. */
export const MAX_JSON_DIFF_ENTRIES = 200;

export interface NamedValue {
  name: string;
  value: string;
}

export interface ChangedValue {
  name: string;
  before: string;
  after: string;
}

export interface KeyedDiff {
  added: NamedValue[];
  removed: NamedValue[];
  changed: ChangedValue[];
}

export interface JsonDiffEntry {
  /** `$` for the root, then `.key` and `[index]` steps. */
  path: string;
  op: 'add' | 'remove' | 'replace';
  before?: unknown;
  after?: unknown;
}

export interface JsonDiff {
  entries: JsonDiffEntry[];
  /** More than `MAX_JSON_DIFF_ENTRIES` differences existed. */
  truncated: boolean;
}

/** `text` cut to `MAX_DIFF_VALUE_CHARS`, saying how much was left out. */
export function clip(text: string): string {
  if (text.length <= MAX_DIFF_VALUE_CHARS) return text;
  return `${text.slice(0, MAX_DIFF_VALUE_CHARS)}… (${text.length - MAX_DIFF_VALUE_CHARS} more characters)`;
}

/** Headers whose values differ on every request by nature, left out of a header diff unless the caller asks otherwise. */
export const VOLATILE_HEADER_NAMES: readonly string[] = [
  'date',
  'age',
  'expires',
  'last-modified',
  'etag',
  'content-length',
  'x-request-id',
  'x-correlation-id',
  'x-amzn-requestid',
  'x-amz-request-id',
  'x-amz-cf-id',
  'x-amzn-trace-id',
  'x-cloud-trace-context',
  'traceparent',
  'tracestate',
  'cf-ray',
  'server-timing',
  'x-runtime',
  'request-id',
];

function lowercaseKeys(map: Readonly<Record<string, string>>): Map<string, string> {
  return new Map(Object.entries(map).map(([k, v]) => [k.toLowerCase(), v]));
}

/** Added, removed and changed entries between two flat name→value maps (names compared case-insensitively). */
export function diffKeyed(
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>,
  ignore: ReadonlySet<string> = new Set(),
): KeyedDiff {
  const a = lowercaseKeys(before);
  const b = lowercaseKeys(after);
  const result: KeyedDiff = { added: [], removed: [], changed: [] };
  for (const [name, value] of b) {
    if (ignore.has(name)) continue;
    const old = a.get(name);
    if (old === undefined) result.added.push({ name, value: clip(value) });
    else if (old !== value) result.changed.push({ name, before: clip(old), after: clip(value) });
  }
  for (const [name, value] of a) {
    if (!ignore.has(name) && !b.has(name)) result.removed.push({ name, value: clip(value) });
  }
  return result;
}

/** A header map with multi-value headers joined one per line, as `diffKeyed` takes it. */
export function flattenHeaders(headers: HeaderMap | undefined): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (value !== undefined) flat[name] = Array.isArray(value) ? value.join('\n') : value;
  }
  return flat;
}

/** A URL split into its path and its query parameters (repeated ones joined with `&`); `undefined` when it doesn't parse. */
export function splitUrl(url: string): { path: string; query: Record<string, string> } | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  const query: Record<string, string> = {};
  for (const key of new Set(parsed.searchParams.keys())) query[key] = parsed.searchParams.getAll(key).join('&');
  return { path: parsed.pathname, query };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A value for a diff entry: scalars as they are (long strings cut), objects and arrays as clipped JSON text. */
function entryValue(value: unknown): unknown {
  if (typeof value === 'string') return clip(value);
  if (value !== null && typeof value === 'object') return clip(JSON.stringify(value));
  return value;
}

const childPath = (path: string, key: string): string =>
  /^[A-Za-z_$][\w$]*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`;

interface Walk {
  entries: JsonDiffEntry[];
  truncated: boolean;
}

function record(walk: Walk, entry: JsonDiffEntry): void {
  if (walk.entries.length >= MAX_JSON_DIFF_ENTRIES) {
    walk.truncated = true;
    return;
  }
  walk.entries.push(entry);
}

function walkArrays(before: unknown[], after: unknown[], path: string, walk: Walk): void {
  for (let i = 0; i < Math.max(before.length, after.length) && !walk.truncated; i++) {
    const p = `${path}[${i}]`;
    if (i >= before.length) record(walk, { path: p, op: 'add', after: entryValue(after[i]) });
    else if (i >= after.length) record(walk, { path: p, op: 'remove', before: entryValue(before[i]) });
    else walkJson(before[i], after[i], p, walk);
  }
}

function walkObjects(before: Record<string, unknown>, after: Record<string, unknown>, path: string, walk: Walk): void {
  for (const key of Object.keys(before)) {
    if (walk.truncated) return;
    const p = childPath(path, key);
    if (!Object.hasOwn(after, key)) record(walk, { path: p, op: 'remove', before: entryValue(before[key]) });
    else walkJson(before[key], after[key], p, walk);
  }
  for (const key of Object.keys(after)) {
    if (walk.truncated) return;
    if (!Object.hasOwn(before, key))
      record(walk, { path: childPath(path, key), op: 'add', after: entryValue(after[key]) });
  }
}

function walkJson(before: unknown, after: unknown, path: string, walk: Walk): void {
  if (Array.isArray(before) && Array.isArray(after)) return walkArrays(before, after, path, walk);
  if (isPlainObject(before) && isPlainObject(after)) return walkObjects(before, after, path, walk);
  if (before !== after) record(walk, { path, op: 'replace', before: entryValue(before), after: entryValue(after) });
}

/** The differences between two parsed JSON values, array elements compared by position. */
export function diffJson(before: unknown, after: unknown): JsonDiff {
  const walk: Walk = { entries: [], truncated: false };
  walkJson(before, after, '$', walk);
  return walk;
}
