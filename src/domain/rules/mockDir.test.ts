import { describe, expect, it } from 'vitest';
import { bodyDirCandidates, contentTypeForFileName, requestPathToDirLookup } from './mockDir';

describe('requestPathToDirLookup', () => {
  it('maps the whole path under the default "/" prefix, ignoring the query string', () => {
    expect(requestPathToDirLookup('/users/42?page=2')).toEqual({
      ok: true,
      segments: ['users', '42'],
      isDirectoryRequest: false,
    });
  });

  it('removes bodyDirPrefix, with or without its trailing slash', () => {
    expect(requestPathToDirLookup('/v1/users', '/v1')).toMatchObject({ ok: true, segments: ['users'] });
    expect(requestPathToDirLookup('/v1/users', '/v1/')).toMatchObject({ ok: true, segments: ['users'] });
  });

  it('treats the prefix itself, and a trailing slash, as a folder request', () => {
    expect(requestPathToDirLookup('/v1', '/v1/')).toEqual({ ok: true, segments: [], isDirectoryRequest: true });
    expect(requestPathToDirLookup('/v1/docs/', '/v1/')).toEqual({
      ok: true,
      segments: ['docs'],
      isDirectoryRequest: true,
    });
  });

  it('answers 404 for a path outside the prefix', () => {
    expect(requestPathToDirLookup('/v2/users', '/v1/')).toMatchObject({ ok: false, status: 404 });
    // "/v10" shares the characters but isn't under "/v1/".
    expect(requestPathToDirLookup('/v10/users', '/v1')).toMatchObject({ ok: false, status: 404 });
  });

  it('decodes percent-encoding in each segment', () => {
    expect(requestPathToDirLookup('/files/my%20report.json')).toMatchObject({
      ok: true,
      segments: ['files', 'my report.json'],
    });
  });

  it.each(['/a/../b', '/a/%2e%2e/b', '/a/./b', '/a/..%2fb', '/a/%5c..', '/a/x%00y', '/a/%zz'])(
    'refuses %s with a 400 rather than looking it up',
    (rawPath) => {
      expect(requestPathToDirLookup(rawPath)).toMatchObject({ ok: false, status: 400 });
    },
  );
});

describe('bodyDirCandidates', () => {
  it('tries the exact path, then .json, then the index files', () => {
    expect(bodyDirCandidates({ ok: true, segments: ['users', '42'], isDirectoryRequest: false })).toEqual([
      ['users', '42'],
      ['users', '42.json'],
      ['users', '42', 'index.html'],
      ['users', '42', 'index.json'],
    ]);
  });

  it('does not add a second .json to a path that already ends in it', () => {
    expect(bodyDirCandidates({ ok: true, segments: ['a.json'], isDirectoryRequest: false })).toEqual([
      ['a.json'],
      ['a.json', 'index.html'],
      ['a.json', 'index.json'],
    ]);
  });

  it('goes straight to the index files for a folder request', () => {
    expect(bodyDirCandidates({ ok: true, segments: [], isDirectoryRequest: true })).toEqual([
      ['index.html'],
      ['index.json'],
    ]);
  });
});

describe('contentTypeForFileName', () => {
  it('knows common web file types, case-insensitively', () => {
    expect(contentTypeForFileName('users/42.json')).toBe('application/json; charset=utf-8');
    expect(contentTypeForFileName('INDEX.HTML')).toBe('text/html; charset=utf-8');
    expect(contentTypeForFileName('logo.png')).toBe('image/png');
  });

  it('guesses nothing for an unknown or missing extension', () => {
    expect(contentTypeForFileName('users/42')).toBeUndefined();
    expect(contentTypeForFileName('data.bin')).toBeUndefined();
    expect(contentTypeForFileName('.env')).toBeUndefined();
  });
});
