import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MockBodyDirReader } from './ports/mockBodyDirReader';
import { resolveMockDirAction } from './resolveMockDirAction';

describe('resolveMockDirAction', () => {
  let base: string;

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), 'detour-mockdir-'));
    fs.mkdirSync(path.join(base, 'api'));
  });

  afterEach(() => {
    fs.rmSync(base, { recursive: true, force: true });
  });

  function reader(files: Record<string, string>): { dirReader: MockBodyDirReader; asked: string[][] } {
    const asked: string[][] = [];
    return {
      asked,
      dirReader: {
        readFirst(_dir, candidates) {
          for (const c of candidates) {
            asked.push(c);
            const relativePath = c.join('/');
            if (files[relativePath] !== undefined) return { relativePath, bytes: Buffer.from(files[relativePath]) };
          }
          return undefined;
        },
      },
    };
  }

  it('serves the file the request path names, with a Content-Type from its extension and the rule status', () => {
    const { dirReader } = reader({ 'users/42.json': '{"id":42}' });
    const res = resolveMockDirAction(
      { type: 'mock', status: 201, bodyDir: 'api', bodyDirPrefix: '/v1/' },
      { basePath: base, dirReader, allowExternalPaths: false, requestPath: '/v1/users/42?x=1' },
    );
    expect(res.status).toBe(201);
    expect(res.body.toString()).toBe('{"id":42}');
    expect(res.headers['Content-Type']).toBe('application/json; charset=utf-8');
  });

  it("lets the rule's own Content-Type win over the extension's", () => {
    const { dirReader } = reader({ 'page.html': '<p>' });
    const res = resolveMockDirAction(
      { type: 'mock', bodyDir: 'api', headers: { 'content-type': 'text/plain' } },
      { basePath: base, dirReader, allowExternalPaths: false, requestPath: '/page.html' },
    );
    expect(res.headers['content-type']).toBe('text/plain');
    expect(res.headers['Content-Type']).toBeUndefined();
  });

  it('answers 404 naming what it tried, keeping other rule headers', () => {
    const { dirReader } = reader({});
    const res = resolveMockDirAction(
      { type: 'mock', bodyDir: 'api', headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'x/y' } },
      { basePath: base, dirReader, allowExternalPaths: false, requestPath: '/nope' },
    );
    expect(res.status).toBe(404);
    expect(res.body.toString()).toContain('nope, nope.json, nope/index.html, nope/index.json');
    expect(res.headers['Access-Control-Allow-Origin']).toBe('*');
    expect(res.headers['Content-Type']).toBe('text/plain; charset=utf-8');
  });

  it('answers 400 for a path that tries to leave the folder, without reading anything', () => {
    const { dirReader, asked } = reader({});
    const res = resolveMockDirAction(
      { type: 'mock', bodyDir: 'api' },
      { basePath: base, dirReader, allowExternalPaths: false, requestPath: '/..%2f..%2fsecret' },
    );
    expect(res.status).toBe(400);
    expect(asked).toEqual([]);
  });

  it('throws for a bodyDir that is missing or outside rules.json directory', () => {
    const { dirReader } = reader({});
    const options = { basePath: base, dirReader, allowExternalPaths: false, requestPath: '/' };
    expect(() => resolveMockDirAction({ type: 'mock', bodyDir: 'missing' }, options)).toThrow(
      /not an existing directory/,
    );
    expect(() => resolveMockDirAction({ type: 'mock', bodyDir: '..' }, options)).toThrow(/outside of the rules.json/);
  });
});
