import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveRuleDirPath, resolveRulePath } from './safeRulePath';

describe('resolveRulePath (issue #98)', () => {
  it('resolves a plain relative path against basePath', () => {
    expect(resolveRulePath('/base/rules', './script.js', 'script.path', false)).toBe(
      path.resolve('/base/rules', 'script.js'),
    );
  });

  it('rejects an absolute path outside basePath', () => {
    expect(() => resolveRulePath('/base/rules', '/etc/passwd', 'mock.bodyFile', false)).toThrow(/resolves outside/);
  });

  it('rejects a `../` path that escapes basePath', () => {
    expect(() => resolveRulePath('/base/rules', '../../etc/passwd', 'mock.bodyFile', false)).toThrow(
      /resolves outside/,
    );
  });

  it('includes the field label in the error message', () => {
    expect(() => resolveRulePath('/base/rules', '/etc/passwd', 'script.path', false)).toThrow(/script\.path/);
  });

  it('allows a path outside basePath when allowExternal is true', () => {
    expect(resolveRulePath('/base/rules', '/etc/passwd', 'mock.bodyFile', true)).toBe('/etc/passwd');
  });

  // `/base/rules` doesn't exist on disk, so there's nothing for
  // `fs.realpathSync` to check (symlink or directory) — this only pins down
  // the purely-lexical fallback. See the real-filesystem describe block
  // below for what actually happens once `basePath` exists (it's always a
  // real, existing directory in practice), including that `.` is rejected
  // there since it does not resolve to a regular file.
  it('returns the lexical basePath itself when nothing exists on disk to check', () => {
    expect(resolveRulePath('/base/rules', '.', 'script.path', false)).toBe(path.resolve('/base/rules'));
  });

  it('allows a nested subdirectory path', () => {
    expect(resolveRulePath('/base/rules', 'scripts/hook.js', 'script.path', false)).toBe(
      path.resolve('/base/rules', 'scripts/hook.js'),
    );
  });

  // A path that doesn't exist on disk can't be checked for a symlink escape
  // (there's nothing to fs.realpathSync), so the lexical check above is the
  // only guard — and that's fine: the actual read/require call this feeds
  // into raises its own not-found error either way. All the fixtures above
  // use fictional paths like `/base/rules` for exactly this reason.
  describe('symlink escapes (real filesystem)', () => {
    let dir: string;
    let root: string;
    let outside: string;

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'detour-safe-rule-path-test-'));
      root = path.join(dir, 'rules-dir');
      outside = path.join(dir, 'outside');
      fs.mkdirSync(root);
      fs.mkdirSync(outside);
    });

    afterEach(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });

    it('rejects a file symlink inside basePath that points outside it', () => {
      const target = path.join(outside, 'secret.js');
      fs.writeFileSync(target, 'module.exports = {};');
      const link = path.join(root, 'hook.js');
      fs.symlinkSync(target, link);

      expect(() => resolveRulePath(root, 'hook.js', 'script.path', false)).toThrow(/resolves \(via a symlink\)/);
    });

    it('rejects a path through a symlinked subdirectory that points outside basePath', () => {
      fs.writeFileSync(path.join(outside, 'body.json'), '{}');
      fs.symlinkSync(outside, path.join(root, 'linked-dir'));

      expect(() => resolveRulePath(root, 'linked-dir/body.json', 'mock.bodyFile', false)).toThrow(
        /resolves \(via a symlink\)/,
      );
    });

    it('allows a symlink that stays within basePath', () => {
      const target = path.join(root, 'real.js');
      fs.writeFileSync(target, 'module.exports = {};');
      const link = path.join(root, 'hook.js');
      fs.symlinkSync(target, link);

      expect(resolveRulePath(root, 'hook.js', 'script.path', false)).toBe(link);
    });

    it('allows a symlink escape when allowExternal is true', () => {
      const target = path.join(outside, 'secret.js');
      fs.writeFileSync(target, 'module.exports = {};');
      const link = path.join(root, 'hook.js');
      fs.symlinkSync(target, link);

      expect(resolveRulePath(root, 'hook.js', 'script.path', true)).toBe(link);
    });

    it('allows a real (non-symlinked) file that exists within basePath', () => {
      const target = path.join(root, 'real.js');
      fs.writeFileSync(target, 'module.exports = {};');

      expect(resolveRulePath(root, 'real.js', 'script.path', false)).toBe(target);
    });

    it('rejects a path that does not resolve to a regular file', () => {
      // scriptModuleLoader.ts ultimately calls require() on script.path —
      // require(someDir) follows someDir/package.json's "main", which can
      // point anywhere, including outside basePath entirely. A contained
      // *directory* is therefore not itself safe to hand back, even though
      // it passes every check above.
      fs.mkdirSync(path.join(root, 'subdir'));

      expect(() => resolveRulePath(root, 'subdir', 'script.path', false)).toThrow(/does not resolve to a regular file/);
    });

    it('rejects basePath itself (".") since it does not resolve to a regular file', () => {
      expect(() => resolveRulePath(root, '.', 'script.path', false)).toThrow(/does not resolve to a regular file/);
    });

    it('allows a directory when allowExternal is true', () => {
      // allowExternal is an explicit, deliberate opt-out of every
      // containment check this module applies — the directory guard is no
      // exception, consistent with the symlink-escape tests above.
      fs.mkdirSync(path.join(root, 'subdir'));

      expect(resolveRulePath(root, 'subdir', 'script.path', true)).toBe(path.join(root, 'subdir'));
    });
  });
});

describe('resolveRuleDirPath', () => {
  let base: string;

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), 'detour-ruledir-'));
    fs.mkdirSync(path.join(base, 'fixtures'));
    fs.writeFileSync(path.join(base, 'file.json'), '{}');
  });

  afterEach(() => {
    fs.rmSync(base, { recursive: true, force: true });
  });

  it('resolves an existing directory against basePath', () => {
    expect(resolveRuleDirPath(base, 'fixtures', 'mock.bodyDir', false)).toBe(path.join(base, 'fixtures'));
  });

  it('rejects a missing path or a file', () => {
    expect(() => resolveRuleDirPath(base, 'nope', 'mock.bodyDir', false)).toThrow(/not an existing directory/);
    expect(() => resolveRuleDirPath(base, 'file.json', 'mock.bodyDir', false)).toThrow(/not an existing directory/);
  });

  it('rejects a directory outside basePath unless allowExternal is set', () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'detour-ruledir-out-'));
    try {
      expect(() => resolveRuleDirPath(base, outside, 'mock.bodyDir', false)).toThrow(/resolves outside/);
      expect(resolveRuleDirPath(base, outside, 'mock.bodyDir', true)).toBe(outside);
      fs.symlinkSync(outside, path.join(base, 'link'));
      expect(() => resolveRuleDirPath(base, 'link', 'mock.bodyDir', false)).toThrow(/via a symlink/);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});
