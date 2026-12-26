/**
 * Finds and reads a file inside a `mock` action's `bodyDir`. Implemented
 * against the real filesystem by `infra/fs/mockBodyDirReader.ts` — kept as
 * an interface here so `resolveMockDirAction` (a UseCase) never touches
 * `fs` directly.
 */
export interface MockBodyDirReader {
  /**
   * Tries each candidate (a relative path as segments) under `dirPath` in
   * order and reads the first one that is a regular file inside `dirPath`
   * once symlinks are followed. Returns `undefined` when none is.
   */
  readFirst(dirPath: string, candidates: readonly string[][]): { relativePath: string; bytes: Buffer } | undefined;
}
