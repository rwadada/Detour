import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fsMockBodyDirReader } from './mockBodyDirReader';

describe('fsMockBodyDirReader', () => {
  let root: string;
  let dir: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'detour-dirreader-'));
    dir = path.join(root, 'served');
    fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.json'), 'A');
    fs.writeFileSync(path.join(root, 'secret.txt'), 'SECRET');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('reads the first candidate that is a regular file', () => {
    const found = fsMockBodyDirReader.readFirst(dir, [['missing'], ['sub'], ['a.json']]);
    expect(found).toEqual({ relativePath: 'a.json', bytes: Buffer.from('A') });
  });

  it('returns undefined when no candidate exists', () => {
    expect(fsMockBodyDirReader.readFirst(dir, [['x'], ['y.json']])).toBeUndefined();
  });

  it('skips a symlink inside the folder that points outside it', () => {
    fs.symlinkSync(path.join(root, 'secret.txt'), path.join(dir, 'link.txt'));
    expect(fsMockBodyDirReader.readFirst(dir, [['link.txt']])).toBeUndefined();
  });

  it('follows a symlink that stays inside the folder', () => {
    fs.symlinkSync(path.join(dir, 'a.json'), path.join(dir, 'alias.json'));
    expect(fsMockBodyDirReader.readFirst(dir, [['alias.json']])?.bytes.toString()).toBe('A');
  });
});
