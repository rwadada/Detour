import { describe, expect, it } from 'vitest';
import {
  blankAction,
  blankBodyReplace,
  bodyRewriteMode,
  bodyValueToText,
  describeJsonBodyText,
  describeJsonMergeText,
  isEmptySetRemove,
  mockBodySource,
  mockBodySourcePatch,
  parseActionJson,
  parseBodyValue,
  parseMergeValue,
  parseOptionalInt,
  pathRewriteMode,
  removeListToText,
  setMapToText,
  textToRemoveList,
  textToSetMap,
} from './actionFields';

describe('blankAction', () => {
  it('produces a mock action defaulting to status 200', () => {
    expect(blankAction('mock')).toEqual({ type: 'mock', status: 200 });
  });

  it('produces a route action with a blank host', () => {
    expect(blankAction('route')).toEqual({ type: 'route', host: '' });
  });

  it('produces a bare rewrite action', () => {
    expect(blankAction('rewrite')).toEqual({ type: 'rewrite' });
  });

  it('produces a bare breakpoint action', () => {
    expect(blankAction('breakpoint')).toEqual({ type: 'breakpoint' });
  });

  it('produces a script action with a blank path', () => {
    expect(blankAction('script')).toEqual({ type: 'script', path: '' });
  });
});

describe('setMapToText / textToSetMap', () => {
  it('round-trips a header map through "Name: value" lines', () => {
    const map = { 'X-A': '1', 'X-B': '2' };
    expect(textToSetMap(setMapToText(map))).toEqual(map);
  });

  it('returns undefined (not {}) for blank text', () => {
    expect(textToSetMap('')).toBeUndefined();
    expect(textToSetMap('   \n  ')).toBeUndefined();
  });

  it('renders an empty/undefined map as an empty string', () => {
    expect(setMapToText(undefined)).toBe('');
    expect(setMapToText({})).toBe('');
  });
});

describe('removeListToText / textToRemoveList', () => {
  it('round-trips a name list through a comma-separated line', () => {
    expect(textToRemoveList(removeListToText(['a', 'b']))).toEqual(['a', 'b']);
  });

  it('trims each name and drops empties', () => {
    expect(textToRemoveList(' a ,, b ,')).toEqual(['a', 'b']);
  });

  it('returns undefined (not []) for blank text', () => {
    expect(textToRemoveList('')).toBeUndefined();
    expect(textToRemoveList('  ,  ,')).toBeUndefined();
  });
});

describe('isEmptySetRemove', () => {
  it('is true for undefined', () => {
    expect(isEmptySetRemove(undefined)).toBe(true);
  });

  it('is true for an object with empty set/remove', () => {
    expect(isEmptySetRemove({ set: {}, remove: [] })).toBe(true);
  });

  it('is false when set has entries', () => {
    expect(isEmptySetRemove({ set: { a: '1' } })).toBe(false);
  });

  it('is false when remove has entries', () => {
    expect(isEmptySetRemove({ remove: ['a'] })).toBe(false);
  });
});

describe('parseBodyValue / bodyValueToText', () => {
  it('parses valid JSON into its value', () => {
    expect(parseBodyValue('{"a":1}')).toEqual({ a: 1 });
    expect(parseBodyValue('[1,2,3]')).toEqual([1, 2, 3]);
    expect(parseBodyValue('42')).toBe(42);
  });

  it('keeps non-JSON text as a plain string', () => {
    expect(parseBodyValue('hello world')).toBe('hello world');
  });

  it('returns undefined for blank text', () => {
    expect(parseBodyValue('')).toBeUndefined();
    expect(parseBodyValue('   ')).toBeUndefined();
  });

  it('round-trips an object through bodyValueToText/parseBodyValue', () => {
    const value = { id: 1, name: 'x' };
    expect(parseBodyValue(bodyValueToText(value))).toEqual(value);
  });

  it('round-trips a plain string unchanged', () => {
    expect(bodyValueToText('plain text')).toBe('plain text');
    expect(parseBodyValue('plain text')).toBe('plain text');
  });

  it('renders undefined as an empty string', () => {
    expect(bodyValueToText(undefined)).toBe('');
  });
});

describe('describeJsonBodyText', () => {
  it('reports valid JSON, with the parsed value', () => {
    expect(describeJsonBodyText('{"id": 1}')).toEqual({ validJson: true, parsed: { id: 1 }, status: '✓ Valid JSON' });
    expect(describeJsonBodyText('[1, 2, 3]')).toEqual({ validJson: true, parsed: [1, 2, 3], status: '✓ Valid JSON' });
  });

  it('reports blank text as "Empty", not invalid', () => {
    expect(describeJsonBodyText('')).toEqual({ validJson: false, status: 'Empty' });
    expect(describeJsonBodyText('   ')).toEqual({ validJson: false, status: 'Empty' });
  });

  // The exact case the field's own doc comment calls out: `parseBodyValue`
  // silently accepts this same text as the literal string body it is, so
  // the status caption is what actually tells a user their JSON has a typo
  // instead of just quietly sending it as-is.
  it('reports a JSON-typo (e.g. a truncated object) as not valid, not as an error', () => {
    const result = describeJsonBodyText('{"id": 1');
    expect(result.validJson).toBe(false);
    expect(result.parsed).toBeUndefined();
    expect(result.status).toMatch(/not valid json/i);
  });

  it('reports genuinely plain text (never meant to be JSON) as not valid, same as a typo', () => {
    const result = describeJsonBodyText('hello world');
    expect(result.validJson).toBe(false);
    expect(result.status).toMatch(/not valid json/i);
  });

  // Copilot review, PR #125: `validJson: true` means `text` parsed *as
  // JSON*, not that the result is an object/array/number — a quoted JSON
  // string literal is itself valid JSON and still parses to a plain
  // (unquoted) string, same `typeof` as the "not valid" fallback case above
  // would produce. `JsonBodyStatus.validJson`'s own doc comment calls this
  // out explicitly.
  it('reports a quoted JSON string literal as valid, even though it parses to a plain string', () => {
    expect(describeJsonBodyText('"hello"')).toEqual({ validJson: true, parsed: 'hello', status: '✓ Valid JSON' });
  });

  // Copilot review, PR #125: the original version of this test inferred
  // "did this parse as JSON" from `typeof parseBodyValue(text) !== 'string'`
  // — the same wrong assumption `validJson`'s old doc comment made, and
  // just as wrong here: it misclassified a quoted JSON string literal
  // (`'"hello"'`, `typeof` string despite being valid JSON) as not having
  // parsed. Checking `parseBodyValue`'s actual *value* against `describeJsonBodyText`'s
  // own `parsed` (on the valid side) or the raw input (on the invalid
  // side — `parseBodyValue`'s fallback) instead ties this to the real
  // contract both functions share, not a type-based proxy for it. Blank
  // text is excluded — `parseBodyValue`'s `undefined` and
  // `describeJsonBodyText`'s "Empty" are already covered by their own
  // tests above and don't fit either branch here.
  it('agrees with parseBodyValue: valid text parses to the same value, invalid text falls back to the literal input', () => {
    for (const text of ['{"a":1}', '[1,2,3]', '42', 'hello world', '{"a":1', '"hello"']) {
      const { validJson, parsed } = describeJsonBodyText(text);
      expect(parseBodyValue(text)).toEqual(validJson ? parsed : text);
    }
  });
});

describe('bodyRewriteMode', () => {
  it('is "none" for undefined', () => {
    expect(bodyRewriteMode(undefined)).toBe('none');
  });

  it('is "set" when set is present', () => {
    expect(bodyRewriteMode({ set: { a: 1 } })).toBe('set');
  });

  it('is "file" when setFile is present', () => {
    expect(bodyRewriteMode({ setFile: 'fixtures/users.json' })).toBe('file');
  });

  it('is "transform" when replace has entries', () => {
    expect(bodyRewriteMode({ replace: [{ find: 'a', replacement: 'b' }] })).toBe('transform');
  });

  it('is "transform" when merge is present', () => {
    expect(bodyRewriteMode({ merge: { a: 1 } })).toBe('transform');
  });

  it('is "transform" when both replace and merge are present (they compose — see the type\'s doc comment)', () => {
    expect(bodyRewriteMode({ replace: [{ find: 'a', replacement: 'b' }], merge: { a: 1 } })).toBe('transform');
  });

  it('is "none" for an empty replace array', () => {
    expect(bodyRewriteMode({ replace: [] })).toBe('none');
  });

  it('prefers set over replace/merge when multiple are (unusually) present', () => {
    expect(bodyRewriteMode({ set: 'x', merge: { a: 1 } })).toBe('set');
  });
});

describe('pathRewriteMode', () => {
  it('is "none" for undefined', () => {
    expect(pathRewriteMode(undefined)).toBe('none');
  });

  it('is "set" when set is present', () => {
    expect(pathRewriteMode({ set: '/people/1' })).toBe('set');
  });

  it('is "replace" when replace has entries', () => {
    expect(pathRewriteMode({ replace: [{ find: 'a', replacement: 'b' }] })).toBe('replace');
  });

  it('is "none" for an empty replace array', () => {
    expect(pathRewriteMode({ replace: [] })).toBe('none');
  });

  it('prefers set over replace when both are (unusually) present', () => {
    expect(pathRewriteMode({ set: '/x', replace: [{ find: 'a', replacement: 'b' }] })).toBe('set');
  });
});

describe('blankBodyReplace', () => {
  it('produces an empty find/replacement row', () => {
    expect(blankBodyReplace()).toEqual({ find: '', replacement: '' });
  });
});

describe('parseOptionalInt', () => {
  it('treats blank text as unset', () => {
    expect(parseOptionalInt('')).toBeUndefined();
    expect(parseOptionalInt('   ')).toBeUndefined();
  });

  it('parses a valid integer', () => {
    expect(parseOptionalInt('8080')).toBe(8080);
  });

  it('preserves an explicit 0 rather than treating it as unset', () => {
    expect(parseOptionalInt('0')).toBe(0);
  });

  it('returns undefined for non-numeric text', () => {
    expect(parseOptionalInt('abc')).toBeUndefined();
  });
});

describe('parseMergeValue / describeJsonMergeText (issue #282)', () => {
  it('accepts a valid JSON object', () => {
    expect(parseMergeValue('{"status": "confirmed", "old": null}')).toEqual({ status: 'confirmed', old: null });
    expect(describeJsonMergeText('{"status": "confirmed"}')).toEqual({
      validJson: true,
      invalidMerge: false,
      parsed: { status: 'confirmed' },
      status: '✓ Valid JSON object',
    });
  });

  it('treats blank text as empty and valid', () => {
    expect(parseMergeValue('')).toBeUndefined();
    expect(parseMergeValue('   ')).toBeUndefined();
    expect(describeJsonMergeText('')).toEqual({ validJson: false, invalidMerge: false, status: 'Empty' });
  });

  it('rejects invalid JSON syntax instead of falling back to a literal string', () => {
    expect(parseMergeValue('{"status": ')).toBeUndefined();
    const status = describeJsonMergeText('{"status": ');
    expect(status.validJson).toBe(false);
    expect(status.invalidMerge).toBe(true);
    expect(status.status).toMatch(/invalid json/i);
  });

  it('rejects valid JSON that is not a plain object (array, null, primitive)', () => {
    for (const input of ['[1, 2]', 'null', '42', '"hello"', 'true']) {
      expect(parseMergeValue(input)).toBeUndefined();
      const status = describeJsonMergeText(input);
      expect(status.validJson).toBe(true);
      expect(status.invalidMerge).toBe(true);
      expect(status.status).toMatch(/json object/i);
    }
  });
});

describe('parseActionJson (issue #282)', () => {
  it('parses a valid RuleAction object', () => {
    expect(parseActionJson('{"type": "mock", "status": 200, "body": {"id": 1}}')).toEqual({
      ok: true,
      action: { type: 'mock', status: 200, body: { id: 1 } },
    });
  });

  it('rejects malformed JSON syntax', () => {
    const result = parseActionJson('{"type": "mock", "body": {');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/invalid json/i);
  });

  it('rejects non-object JSON values (null, array, primitive) so rule.action.type never throws', () => {
    for (const input of ['null', '[]', '123', '"mock"']) {
      const result = parseActionJson(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toMatch(/json object/i);
    }
  });

  it('rejects an object without a recognized RuleAction type (e.g. a bare response body pasted into Edit as JSON)', () => {
    for (const input of ['{"id": 1, "name": "Alice"}', '{"type": "unknown"}', '{"type": 123}']) {
      const result = parseActionJson(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toMatch(/valid "type"/i);
    }
  });
});

describe('mockBodySource', () => {
  it('picks the source a mock action uses', () => {
    expect(mockBodySource({ type: 'mock', body: 'x' })).toBe('inline');
    expect(mockBodySource({ type: 'mock', bodyFile: 'a.json' })).toBe('file');
    expect(mockBodySource({ type: 'mock', bodyDir: 'fixtures' })).toBe('dir');
  });
});

describe('mockBodySourcePatch', () => {
  const values = { body: { a: 1 }, bodyFile: 'a.json', bodyDir: 'fixtures', bodyDirPrefix: '/v1/' };

  it('sets only the chosen source, clearing the others', () => {
    expect(mockBodySourcePatch('dir', values)).toEqual({
      body: undefined,
      bodyFile: undefined,
      bodyDir: 'fixtures',
      bodyDirPrefix: '/v1/',
    });
    expect(mockBodySourcePatch('file', values)).toEqual({
      body: undefined,
      bodyFile: 'a.json',
      bodyDir: undefined,
      bodyDirPrefix: undefined,
    });
    expect(mockBodySourcePatch('inline', values)).toMatchObject({ body: { a: 1 }, bodyDir: undefined });
  });

  it('leaves a blank folder path unset rather than empty', () => {
    expect(mockBodySourcePatch('dir', { ...values, bodyDir: '', bodyDirPrefix: '' })).toMatchObject({
      bodyDir: undefined,
      bodyDirPrefix: undefined,
    });
  });
});
