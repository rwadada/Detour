/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular imports make module boundaries and initialization order hard to reason about.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      comment: "A module nothing imports and that isn't an entry point is probably dead code.",
      // filterExpression.ts has no importer inside this graph: the dashboard imports it (through
      // its `@detour/domain/*` alias), and the CLI side starts to once the control API takes `?q=`.
      from: { orphan: true, pathNot: ['\\.test\\.tsx?$', '^src/domain/exchange/filterExpression\\.ts$'] },
      to: {},
    },
  ],
  options: {
    // Two module graphs (the Node CLI package and the standalone Vite
    // dashboard) — analyzed via separate invocations (see the `dep-cruise`
    // npm script) rather than one shared config. The dashboard reaches into
    // the CLI package only for a few environment-neutral Domain modules
    // through its `@detour/domain/*` alias (see web/tsconfig.app.json); the
    // wire protocol types are still mirrored, not imported.
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    exclude: '\\.test\\.tsx?$',
  },
};
