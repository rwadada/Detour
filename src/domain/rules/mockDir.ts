/**
 * Pure helpers for a `mock` action's `bodyDir` ("Map Local" for a whole
 * folder): turning a request's URL path into the file paths to try under
 * that directory, and picking a Content-Type from a file's extension.
 * Reading the directory is Infrastructure's job (see
 * `infra/fs/mockBodyDirReader.ts`).
 */

/** Where a request path points under `bodyDir`, or why it can't point anywhere. */
export type DirLookup =
  | { ok: true; segments: string[]; isDirectoryRequest: boolean }
  | { ok: false; status: 400 | 404; reason: string };

/** Normalizes `bodyDirPrefix` to start and end with "/" (so "/v1" and "/v1/" mean the same thing). */
function normalizePrefix(prefix: string | undefined): string {
  let p = prefix ?? '/';
  if (!p.startsWith('/')) p = `/${p}`;
  if (!p.endsWith('/')) p = `${p}/`;
  return p;
}

/**
 * Splits a request's raw (still percent-encoded) URL path into the path
 * segments to look up under `bodyDir`, after removing `bodyDirPrefix`.
 * The query string and fragment play no part, so `/users?page=2` maps to
 * the same file as `/users`.
 *
 * The request path is controlled by whoever sends the request, so every
 * decoded segment is checked: `.`/`..`, an encoded `/` or `\`, and a NUL
 * byte are refused (400) rather than looked up. The infra reader still
 * checks that the file it finally opens is inside the directory.
 */
export function requestPathToDirLookup(rawPath: string, bodyDirPrefix?: string): DirLookup {
  const pathname = rawPath.split(/[?#]/, 1)[0] || '/';
  const prefix = normalizePrefix(bodyDirPrefix);
  // "/v1" (no trailing slash) is the folder itself, same as "/v1/".
  const candidate = pathname === prefix.slice(0, -1) ? prefix : pathname;
  if (!candidate.startsWith(prefix)) {
    return { ok: false, status: 404, reason: `the request path "${pathname}" does not start with "${prefix}"` };
  }
  const rest = candidate.slice(prefix.length);
  const segments: string[] = [];
  for (const raw of rest.split('/')) {
    if (raw === '') continue;
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return { ok: false, status: 400, reason: `the request path segment "${raw}" is not valid percent-encoding` };
    }
    if (decoded === '.' || decoded === '..' || /[/\\\0]/.test(decoded)) {
      return { ok: false, status: 400, reason: `the request path segment "${raw}" is not allowed in a bodyDir lookup` };
    }
    segments.push(decoded);
  }
  return { ok: true, segments, isDirectoryRequest: rest === '' || rest.endsWith('/') };
}

/** Index files tried, in order, for a request that names the folder itself (or a sub-folder). */
export const BODY_DIR_INDEX_FILES = ['index.html', 'index.json'] as const;

/**
 * The relative file paths (as segment lists) to try under `bodyDir`, in
 * order: the exact path; the same path plus `.json` (so an API path like
 * `/users/42` can live in `users/42.json`); then the index files, in case
 * the path names a folder. A request for a folder (empty path or a
 * trailing "/") goes straight to the index files.
 */
export function bodyDirCandidates(lookup: Extract<DirLookup, { ok: true }>): string[][] {
  const { segments, isDirectoryRequest } = lookup;
  const candidates: string[][] = [];
  if (!isDirectoryRequest && segments.length > 0) {
    candidates.push(segments);
    const last = segments[segments.length - 1]!;
    if (!last.toLowerCase().endsWith('.json')) {
      candidates.push([...segments.slice(0, -1), `${last}.json`]);
    }
  }
  for (const index of BODY_DIR_INDEX_FILES) candidates.push([...segments, index]);
  return candidates;
}

const CONTENT_TYPES: Record<string, string> = {
  json: 'application/json; charset=utf-8',
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  pdf: 'application/pdf',
  wasm: 'application/wasm',
  woff: 'font/woff',
  woff2: 'font/woff2',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  map: 'application/json; charset=utf-8',
};

/** A Content-Type for a file name's extension, or undefined for one this list doesn't know (no header is guessed then). */
export function contentTypeForFileName(fileName: string): string | undefined {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return undefined;
  return CONTENT_TYPES[fileName.slice(dot + 1).toLowerCase()];
}
