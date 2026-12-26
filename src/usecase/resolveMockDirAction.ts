import { bodyDirCandidates, contentTypeForFileName, requestPathToDirLookup } from '../domain/rules/mockDir';
import { buildMockResponse, type MockResponse } from '../domain/rules/mockResponse';
import { resolveRuleDirPath } from '../domain/rules/safeRulePath';
import type { MockAction } from '../domain/rules/types';
import type { MockBodyDirReader } from './ports/mockBodyDirReader';

export interface ResolveMockDirOptions {
  /** Directory rules.json lives in — the base for `bodyDir`. */
  basePath: string;
  dirReader: MockBodyDirReader;
  /** See `resolveRulePath`'s doc comment (issue #98). */
  allowExternalPaths: boolean;
  /** The request's raw (percent-encoded) URL path, query string included or not. */
  requestPath: string;
}

/** A plain-text error response that keeps the rule's own headers (CORS ones, say) but not its Content-Type/-Length. */
function errorResponse(action: MockAction, status: 400 | 404, message: string): MockResponse {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(action.headers ?? {})) {
    const lower = key.toLowerCase();
    if (lower !== 'content-type' && lower !== 'content-length') headers[key] = value;
  }
  headers['Content-Type'] = 'text/plain; charset=utf-8';
  return buildMockResponse({ type: 'mock', status, headers, body: `detour: ${message}` });
}

/**
 * Resolves a `mock` action's `bodyDir` ("Map Local" for a folder) into a
 * response: the file under `bodyDir` that the request's URL path names
 * (after `bodyDirPrefix` is removed), with a Content-Type from its
 * extension unless the rule's `headers` set one. See `bodyDirCandidates`
 * for the order files are tried in.
 *
 * Throws when `bodyDir` itself is unusable (missing, not a directory, or
 * outside rules.json's directory without `allowExternalPaths`) — a broken
 * rule, reported like any other mock failure. A request that names no file
 * gets a 404, and a path that tries to leave the directory a 400; both are
 * ordinary outcomes of the request, not of the rule, so they don't throw.
 */
export function resolveMockDirAction(action: MockAction, options: ResolveMockDirOptions): MockResponse {
  const bodyDir = action.bodyDir!;
  const dirPath = resolveRuleDirPath(options.basePath, bodyDir, 'mock.bodyDir', options.allowExternalPaths);
  const lookup = requestPathToDirLookup(options.requestPath, action.bodyDirPrefix);
  if (!lookup.ok) return errorResponse(action, lookup.status, `bodyDir "${bodyDir}": ${lookup.reason}`);
  const candidates = bodyDirCandidates(lookup);
  const found = options.dirReader.readFirst(dirPath, candidates);
  if (!found) {
    const tried = candidates.map((c) => c.join('/')).join(', ');
    return errorResponse(action, 404, `bodyDir "${bodyDir}" has no file for this request (tried: ${tried})`);
  }
  return buildMockResponse(action, {
    bytes: found.bytes,
    looksLikeJson: found.relativePath.toLowerCase().endsWith('.json'),
    contentType: contentTypeForFileName(found.relativePath),
  });
}
