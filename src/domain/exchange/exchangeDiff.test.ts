import { describe, expect, it } from 'vitest';
import {
  clip,
  diffJson,
  diffKeyed,
  flattenHeaders,
  MAX_DIFF_VALUE_CHARS,
  MAX_JSON_DIFF_ENTRIES,
  splitUrl,
} from './exchangeDiff';

describe('clip', () => {
  it('leaves short text alone and says how much of long text it cut', () => {
    expect(clip('short')).toBe('short');
    const long = 'x'.repeat(MAX_DIFF_VALUE_CHARS + 5);
    expect(clip(long)).toBe(`${'x'.repeat(MAX_DIFF_VALUE_CHARS)}… (5 more characters)`);
  });
});

describe('diffKeyed', () => {
  it('lists added, removed and changed entries, names compared case-insensitively', () => {
    expect(diffKeyed({ Accept: 'a', 'X-Old': '1', Same: 's' }, { accept: 'b', 'x-new': '2', same: 's' })).toEqual({
      added: [{ name: 'x-new', value: '2' }],
      removed: [{ name: 'x-old', value: '1' }],
      changed: [{ name: 'accept', before: 'a', after: 'b' }],
    });
  });

  it('skips ignored names on both sides', () => {
    expect(diffKeyed({ date: '1', gone: 'x' }, { date: '2', fresh: 'y' }, new Set(['date', 'gone', 'fresh']))).toEqual({
      added: [],
      removed: [],
      changed: [],
    });
  });
});

describe('flattenHeaders / splitUrl', () => {
  it('joins multi-value headers one per line and drops absent ones', () => {
    expect(flattenHeaders({ 'set-cookie': ['a=1', 'b=2'], host: 'h', gone: undefined })).toEqual({
      'set-cookie': 'a=1\nb=2',
      host: 'h',
    });
    expect(flattenHeaders(undefined)).toEqual({});
  });

  it('splits a URL into path and query, joining repeated parameters', () => {
    expect(splitUrl('https://e.com/a/b?x=1&x=2&y=')).toEqual({ path: '/a/b', query: { x: '1&2', y: '' } });
    expect(splitUrl('not a url')).toBeUndefined();
  });
});

describe('diffJson', () => {
  it('walks objects and arrays and reports paths', () => {
    const diff = diffJson(
      { a: 1, list: [1, 2, 3], nested: { keep: true, drop: 'x' }, 'odd key': 1 },
      { a: 2, list: [1, 5], nested: { keep: true, add: { deep: 1 } }, 'odd key': 1, extra: [1] },
    );
    expect(diff.truncated).toBe(false);
    expect(diff.entries).toEqual([
      { path: '$.a', op: 'replace', before: 1, after: 2 },
      { path: '$.list[1]', op: 'replace', before: 2, after: 5 },
      { path: '$.list[2]', op: 'remove', before: 3 },
      { path: '$.nested.drop', op: 'remove', before: 'x' },
      { path: '$.nested.add', op: 'add', after: '{"deep":1}' },
      { path: '$.extra', op: 'add', after: '[1]' },
    ]);
  });

  it('uses bracket paths for keys that are not identifiers, and compares a type change as a replace', () => {
    expect(diffJson({ 'a-b': 1 }, { 'a-b': 2 }).entries).toEqual([
      { path: '$["a-b"]', op: 'replace', before: 1, after: 2 },
    ]);
    expect(diffJson([1, 2], [1, 3]).entries).toEqual([{ path: '$[1]', op: 'replace', before: 2, after: 3 }]);
    expect(diffJson([1], [1, 'n']).entries).toEqual([{ path: '$[1]', op: 'add', after: 'n' }]);
    expect(diffJson({ a: [1] }, { a: { 0: 1 } }).entries).toEqual([
      { path: '$.a', op: 'replace', before: '[1]', after: '{"0":1}' },
    ]);
    expect(diffJson(null, null).entries).toEqual([]);
  });

  it('stops listing at the entry limit and says so', () => {
    const before = Object.fromEntries(Array.from({ length: MAX_JSON_DIFF_ENTRIES + 10 }, (_, i) => [`k${i}`, i]));
    const removeAll = diffJson(before, {});
    expect(removeAll.entries).toHaveLength(MAX_JSON_DIFF_ENTRIES);
    expect(removeAll.truncated).toBe(true);
    const addAll = diffJson({}, before);
    expect(addAll.truncated).toBe(true);
    const arrays = diffJson(
      [],
      Array.from({ length: MAX_JSON_DIFF_ENTRIES + 1 }, (_, i) => i),
    );
    expect(arrays.truncated).toBe(true);
  });
});
