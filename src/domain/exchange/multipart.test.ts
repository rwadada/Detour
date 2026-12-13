import { describe, expect, it } from 'vitest';
import { dispositionParam, joinMultipart, multipartBoundary, parseMultipart, partHeaders } from './multipart';

describe('multipartBoundary', () => {
  it('reads a quoted or bare boundary of a multipart type only', () => {
    expect(multipartBoundary('multipart/form-data; boundary=----abc')).toBe('----abc');
    expect(multipartBoundary('Multipart/Mixed; charset=utf-8; Boundary="a b\\"c"')).toBe('a b"c');
    expect(multipartBoundary('multipart/form-data')).toBeUndefined();
    expect(multipartBoundary('multipart/form-data; boundary=""')).toBeUndefined();
    expect(multipartBoundary('text/plain; boundary=x')).toBeUndefined();
    expect(multipartBoundary(undefined)).toBeUndefined();
  });

  it('does not take a boundary= inside another quoted parameter', () => {
    expect(multipartBoundary('multipart/related; type="text/x; boundary=evil"; boundary=good')).toBe('good');
    expect(multipartBoundary('multipart/related; start; boundary=b')).toBe('b');
  });
});

describe('parseMultipart / joinMultipart', () => {
  it('splits parts, keeping every byte, and joins them back', () => {
    const text = 'pre\r\n--b \r\nA: 1\r\n\r\none\r\n--b\n\ntwo\n--b--\r\nafter';
    const pieces = parseMultipart(text, 'b')!;
    expect(pieces.map((p) => p.type)).toEqual([
      'preamble',
      'delimiter',
      'part',
      'delimiter',
      'part',
      'delimiter',
      'epilogue',
    ]);
    expect(pieces[2]).toEqual({ type: 'part', lead: ' \r\n', headers: 'A: 1', gap: '\r\n\r\n', body: 'one' });
    expect(pieces[4]).toEqual({ type: 'part', lead: '\n', headers: '', gap: '\n', body: 'two' });
    expect(joinMultipart(pieces)).toBe(text);
  });

  it('keeps the last part of a body cut off before its closing delimiter', () => {
    expect(parseMultipart('--b\r\nA: 1\r\n\r\nbo', 'b')?.at(-1)).toMatchObject({ headers: 'A: 1', body: 'bo' });
    expect(parseMultipart('--b\r\nA: 1', 'b')?.at(-1)).toMatchObject({ headers: 'A: 1', gap: '', body: '' });
    expect(parseMultipart('--b', 'b')).toEqual([{ type: 'delimiter', text: '--b' }]);
  });

  it('only counts a delimiter at the start of a line, and finds none in other text', () => {
    expect(parseMultipart('x--b\r\ny', 'b')).toBeUndefined();
    expect(parseMultipart('--a.b', 'a.b')).toHaveLength(1);
    expect(parseMultipart('--axb', 'a.b')).toBeUndefined();
  });
});

describe('partHeaders / dispositionParam', () => {
  it('reads header lines, joining folded ones, and skips lines that are not headers', () => {
    expect(partHeaders('Content-Type: text/plain\r\n  ; charset=utf-8\r\nnot a header\r\nX: y')).toEqual([
      { name: 'content-type', value: 'text/plain ; charset=utf-8' },
      { name: 'x', value: 'y' },
    ]);
  });

  it('reads quoted and bare parameters of a Content-Disposition', () => {
    const value = 'form-data; name="a \\"b\\""; filename=c.txt';
    expect(dispositionParam(value, 'name')).toBe('a "b"');
    expect(dispositionParam(value, 'filename')).toBe('c.txt');
    expect(dispositionParam(value, 'size')).toBeUndefined();
  });

  it('reads parameters one after another, so a quoted value cannot pose as a parameter', () => {
    const value = 'form-data; title="x; name=password"; name="note"';
    expect(dispositionParam(value, 'name')).toBe('note');
    expect(dispositionParam('form-data; title="a\\"; name=b"; name=c', 'name')).toBe('c');
    expect(dispositionParam("form-data; name*=UTF-8''client%5Fsecret", 'name')).toBe('client_secret');
  });
});
