import { resolveRulePath } from '../domain/rules/safeRulePath';
import type { BodyRewrite } from '../domain/rules/types';
import type { MockBodyFileReader } from './ports/mockBodyFileReader';

/**
 * Reads a `rewrite` rule's `body.setFile` (if set) via the injected reader,
 * so the pure `applyBodyRewrite` can use its bytes without touching `fs`.
 * Returns `undefined` when the rule has no `setFile`. Throws — before ever
 * reaching `fileReader` — if the path resolves outside `basePath` and
 * `allowExternalPaths` isn't set (same containment as `mock.bodyFile`, see
 * `resolveRulePath`), and passes through whatever the reader throws for a
 * missing/unreadable file. Callers report the error and leave the body
 * untouched.
 */
export function readBodyRewriteFile(
  rewrite: BodyRewrite,
  side: 'request' | 'response',
  options: { basePath: string; fileReader: MockBodyFileReader; allowExternalPaths?: boolean },
): Buffer | undefined {
  if (rewrite.setFile === undefined) return undefined;
  const { basePath, fileReader, allowExternalPaths = false } = options;
  const filePath = resolveRulePath(basePath, rewrite.setFile, `rewrite.${side}.body.setFile`, allowExternalPaths);
  return fileReader.read(filePath);
}
