// @ts-check
import js from '@eslint/js';
import globals from 'globals';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import sonarjs from 'eslint-plugin-sonarjs';
import tseslint from 'typescript-eslint';
import vitest from '@vitest/eslint-plugin';

/**
 * Flat ESLint config covering both workspaces from the repo root:
 *  - `src/**`, the Node/CLI package (CommonJS, `node:*` APIs)
 *  - `web/src/**`, the React dashboard (browser APIs, JSX)
 *
 * Type-aware (`recommendedTypeChecked`) rules are deliberately skipped in
 * favor of the plain `recommended` sets: this config is meant to run on
 * every Claude Code Stop hook, so keeping it fast (no TS program build) and
 * dependency-light (no per-glob `parserOptions.project` wiring across two
 * separate tsconfigs) matters more here than the extra type-flow checks
 * would buy. `npm run typecheck` already covers type correctness.
 */
export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'web-dist/**',
      'web/dist/**',
      'node_modules/**',
      'web/node_modules/**',
      'coverage/**',
      'release/**',
      '**/__*',
      // Claude Code's EnterWorktree tool checks out full nested copies of
      // this repo (their own tsconfig.json included) under here. Without
      // this, `eslint .` from the repo root walks into them too, and the
      // import-resolver's tsconfig auto-discovery trips over two candidate
      // root dirs (this repo's and the nested one's) and fails on every
      // single file in the run — not just the ones under this path.
      '.claude/worktrees/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  sonarjs.configs.recommended,
  {
    rules: {
      // Past ~4 positional params, callers routinely mis-order same-typed
      // arguments at a call site with no compiler help — an options object
      // makes the mistake structurally impossible instead of relying on
      // reviewers to catch it.
      'max-params': ['warn', 4],
      'max-lines-per-function': ['warn', { max: 60, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // The published CLI entry point, and root-level tool configs: plain
    // CommonJS (matches the root package.json's `"type": "commonjs"`), not
    // compiled from TypeScript. `example.script.js` is the documented
    // `script` rule action example (issue #9) — meant to be copied/edited
    // by users as-is, so it's plain CommonJS too, not compiled.
    files: ['bin/**/*.js', 'example.script.js', '*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    // Build/tooling scripts (e.g. the release-tarball builder, issue #52):
    // plain Node ESM, not compiled from TypeScript.
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      sourceType: 'module',
      globals: globals.node,
    },
  },
  {
    // CLI/proxy/dashboard-server package: Node, CommonJS.
    files: ['src/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    plugins: { boundaries },
    settings: {
      // eslint-plugin-boundaries resolves each import's target file to
      // check it against the element rules below; without a TS-aware
      // resolver it can't follow extensionless relative imports (`./types`
      // → `./types.ts`) and every local dependency silently resolves as
      // "unknown" — which the element-type check below then treats as
      // exempt, defeating the whole rule.
      'import/resolver': {
        typescript: { project: 'tsconfig.json' },
      },
      // Layered architecture (see issue #29): Domain → UseCase → Infra/
      // Presentation, enforced mechanically below rather than by convention.
      // Element patterns intentionally name only the folder (no file
      // extension) — every file nested under it, at any depth, inherits
      // that element's type. `*.test.ts` files are classified separately,
      // by file category (see `boundaries/files` below), so a test living
      // under e.g. usecase/ (like ruleEngine.test.ts, which wires a real
      // Infra adapter for an integration-style test) isn't held to the same
      // restrictions as the UseCase code it's testing.
      //
      // `main` is the composition root: `src/cli.ts` and the per-command
      // modules it wires together, the one place allowed to reach into every
      // layer at once (issue #168). It's an explicit element rather than
      // "whatever matches nothing", which is what it used to be — being
      // unclassified meant the largest file in the repo was exempt from the
      // dependency rules entirely, and nothing stopped another one appearing
      // beside it. `no-unknown-files` below now makes that impossible.
      'boundaries/elements': [
        { type: 'domain', pattern: 'src/domain/**' },
        { type: 'usecase', pattern: 'src/usecase/**' },
        { type: 'infra', pattern: 'src/infra/**' },
        { type: 'presentation', pattern: 'src/presentation/**' },
        { type: 'main', pattern: ['src/cli.ts', 'src/cli.test.ts', 'src/cli.e2e.test.ts'], mode: 'full' },
        { type: 'main', pattern: 'src/commands/**' },
        // Ambient declarations for untyped dependencies — no runtime code,
        // so no layer of their own to belong to.
        { type: 'types', pattern: 'src/types/**' },
      ],
      'boundaries/files': [{ category: 'test', pattern: 'src/**/*.test.ts' }],
    },
    rules: {
      // Issue #207: promote function-length and cognitive-complexity limits from
      // advisory warnings to hard errors on `src/**` so new god functions cannot
      // slip back in silently. Pre-existing exceptions carry an explicit
      // `eslint-disable-next-line` comment citing their tracking issue.
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      'sonarjs/cognitive-complexity': ['error', 25],
      // Wrapping Node's callback-based listen()/close() APIs in a Promise
      // inherently nests a couple of levels deep (executor → listen
      // callback → resolve({ stop: () => new Promise(...) })) — this is a
      // standard, narrow idiom (proxyServer.ts, dashboardServer.ts), not
      // tangled control flow; extracting each one-line callback into a
      // named top-level function would only lose locality.
      'sonarjs/no-nested-functions': ['warn', { threshold: 6 }],
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Domain depends on nothing internal; UseCase depends only on Domain;
      // Infra/Presentation may depend on Domain/UseCase and their own kind,
      // but not on each other — only the composition root (src/cli.ts,
      // unclassified above) is allowed to wire both together. `*.test.ts`
      // files (the `test` file category, see `boundaries/files` above) may
      // import anything, for integration-style test setup.
      //
      // Policy order matters here: eslint-plugin-boundaries v7 resolves
      // `policies` with **last-write-wins** semantics (the last entry that
      // matches a given dependency decides the outcome), not first-match —
      // see node_modules/eslint-plugin-boundaries/dist/rules/Dependencies.js.
      // The blanket `test` exemption below is therefore listed LAST: a test
      // file living under e.g. `src/usecase/**` also matches the `usecase`
      // element-type policy above it, and without this ordering that later
      // (well, textually earlier) type-based policy would win instead and
      // block the exact integration-style imports this exemption exists for
      // (verified by putting it first, which reintroduced the false
      // positive on ruleEngine.test.ts / replayExchange.test.ts).
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            { from: { element: { type: 'domain' } }, allow: { to: { element: { type: 'domain' } } } },
            {
              from: { element: { type: 'usecase' } },
              allow: { to: { element: { types: { anyOf: ['domain', 'usecase'] } } } },
            },
            {
              from: { element: { type: 'infra' } },
              allow: { to: { element: { types: { anyOf: ['domain', 'usecase', 'infra'] } } } },
            },
            {
              from: { element: { type: 'presentation' } },
              allow: { to: { element: { types: { anyOf: ['domain', 'usecase', 'presentation'] } } } },
            },
            {
              // The composition root, by definition: wiring concrete Infra
              // adapters into UseCases is the whole job, so it's the one
              // element allowed to depend on every other.
              from: { element: { type: 'main' } },
              allow: {
                to: { element: { types: { anyOf: ['domain', 'usecase', 'infra', 'presentation', 'main', 'types'] } } },
              },
            },
            {
              from: { file: { categories: 'test' } },
              allow: {
                to: {
                  element: { types: { anyOf: ['domain', 'usecase', 'infra', 'presentation', 'main', 'types'] } },
                },
              },
            },
          ],
        },
      ],
      // Every file under src/ must belong to one of the elements above
      // (issue #168). Without this, a file that matches none is silently
      // exempt from the dependency rules — which is exactly how the former
      // 1,837-line `cli.ts` ended up as the largest unchecked file in the
      // repo. Layer discipline that only applies to files someone remembered
      // to put in the right folder isn't discipline.
      'boundaries/no-unknown-files': 'error',
    },
  },
  {
    // Dashboard SPA: browser, React, JSX/TSX. Builds as its own standalone
    // Vite package. Wire types are mirrored rather than imported across the
    // package boundary (see protocol-parity/check.ts); only a few
    // environment-neutral Domain modules are imported, through the
    // `@detour/domain/*` alias (see web/tsconfig.app.json).
    files: ['web/src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // React Compiler-specific: irrelevant noise since this project isn't
      // opted into the compiler (no babel-plugin-react-compiler in the
      // build) — @tanstack/react-virtual's non-memoizable API is expected.
      'react-hooks/incompatible-library': 'off',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'sonarjs/cognitive-complexity': ['warn', 20],
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // Test files: relax a couple of sonarjs rules that fight normal test
    // idioms (e.g. deliberately duplicated literals/assertions across
    // cases), and guard against hollow tests — a case with no assertion
    // passes trivially, and a disabled or deferred case silently stops
    // being run, both of which defeat a coverage number's whole point.
    files: ['**/*.test.ts', '**/*.test.tsx'],
    plugins: { vitest },
    rules: {
      'sonarjs/no-duplicate-string': 'off',
      'sonarjs/no-identical-functions': 'off',
      // A long `describe`/`it` reflects test *count*, not one function doing
      // too much — not the same code smell `max-lines-per-function` targets.
      'max-lines-per-function': 'off',
      'vitest/expect-expect': 'error',
      'vitest/no-disabled-tests': 'error',
      'vitest/no-focused-tests': 'error',
    },
  },
);
