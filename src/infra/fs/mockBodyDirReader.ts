import fs from 'node:fs';
import path from 'node:path';
import type { MockBodyDirReader } from '../../usecase/ports/mockBodyDirReader';

/**
 * `MockBodyDirReader` (see usecase/ports/mockBodyDirReader.ts) backed by the
 * real filesystem. The candidates come from a request's URL path, which
 * whoever sends the request controls, so each one is kept inside the
 * directory by its *real* path: a symlink inside `bodyDir` that points
 * outside it is skipped rather than followed, even when
 * `--allow-external-script-paths` let `bodyDir` itself live anywhere.
 */
export const fsMockBodyDirReader: MockBodyDirReader = {
  readFirst(dirPath, candidates) {
    const realDir = fs.realpathSync(dirPath);
    for (const segments of candidates) {
      const relativePath = segments.join('/');
      let realFile: string;
      try {
        realFile = fs.realpathSync(path.join(realDir, ...segments));
      } catch {
        continue;
      }
      if (!realFile.startsWith(realDir + path.sep)) continue;
      if (!fs.statSync(realFile, { throwIfNoEntry: false })?.isFile()) continue;
      return { relativePath, bytes: fs.readFileSync(realFile) };
    }
    return undefined;
  },
};
