// Fails when something the root and the `web` workspace must share exists
// twice:
//
//  - a package installed twice by package-lock.json (issue #306), and
//  - a source module the dashboard imports from the CLI package's Domain
//    layer (through its `@detour/domain/*` alias) that has been copied back
//    under web/src. The copy would compile and pass its tests, and the two
//    filter languages would quietly drift apart.
//
// A Dependabot PR that bumps `vite` in web/package.json alone used to leave
// the root's hoisted vite (the one vitest and @vitejs/plugin-react resolve)
// on the old version, so npm nested another vite under web/node_modules —
// and `tsc` then failed on web/vite.config.ts with "TS2321: Excessive stack
// depth", which says nothing about the real cause. This check names it.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const MUST_BE_SINGLE = ['vite', 'vitest', '@vitejs/plugin-react'];

const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
const problems = [];
for (const name of MUST_BE_SINGLE) {
  const copies = Object.entries(lock.packages ?? {})
    .filter(([key]) => key === `node_modules/${name}` || key.endsWith(`/node_modules/${name}`))
    .map(([key, entry]) => `${key}@${entry.version}`);
  if (copies.length > 1) problems.push(`${name}: ${copies.join(', ')}`);
}

const SHARED_SOURCES = ['src/domain/exchange/filterExpression.ts', 'src/domain/exchange/harExport.ts'];

const webSrc = new URL('../web/src/', import.meta.url);
const webFiles = readdirSync(webSrc, { recursive: true }).map(String);
const sourceProblems = [];
for (const shared of SHARED_SOURCES) {
  const stem = path.basename(shared, path.extname(shared));
  const copies = webFiles.filter((file) => /\.tsx?$/.test(file) && path.basename(file).split('.')[0] === stem);
  if (copies.length > 0) sourceProblems.push(`${shared}: web/src/${copies.join(', web/src/')}`);
}

if (problems.length > 0) {
  console.error('package-lock.json installs more than one copy of a package the root and web/ must share:');
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    'Align the version range in package.json and web/package.json, then run `npm install` (or `npm update <name> --package-lock-only`) so a single copy is hoisted.',
  );
}
if (sourceProblems.length > 0) {
  console.error('web/src has its own copy of a module it should import from the CLI package:');
  for (const problem of sourceProblems) console.error(`  ${problem}`);
  console.error(
    'Import the shared module through `@detour/domain/*` instead (see web/tsconfig.app.json), and put its tests next to it under src/.',
  );
}
if (problems.length > 0 || sourceProblems.length > 0) process.exit(1);
