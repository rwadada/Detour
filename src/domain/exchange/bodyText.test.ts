import type { IncomingHttpHeaders } from 'node:http';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decodeBody, decompressBody, MAX_DECODED_BODY_BYTES, utf8Text } from './bodyText';

const json = Buffer.from('{"ok":true,"name":"widget"}');

describe('decompressBody', () => {
  it('reverses gzip, x-gzip, deflate (zlib and raw), br and identity', () => {
    expect(decompressBody(zlib.gzipSync(json), 'gzip')).toEqual(json);
    expect(decompressBody(zlib.gzipSync(json), 'X-GZIP')).toEqual(json);
    expect(decompressBody(zlib.deflateSync(json), 'deflate')).toEqual(json);
    expect(decompressBody(zlib.deflateRawSync(json), 'deflate')).toEqual(json);
    expect(decompressBody(zlib.brotliCompressSync(json), 'br')).toEqual(json);
    expect(decompressBody(json, 'identity')).toEqual(json);
    expect(decompressBody(json, undefined)).toEqual(json);
  });

  it('reverses stacked codings last-applied first', () => {
    expect(decompressBody(zlib.brotliCompressSync(zlib.gzipSync(json)), 'gzip, br')).toEqual(json);
  });

  it('returns the start of a body the capture cap cut short', () => {
    const big = Buffer.from('x'.repeat(100_000) + 'tail');
    const gz = zlib.gzipSync(big);
    const start = decompressBody(gz.subarray(0, Math.floor(gz.length / 2)), 'gzip');
    expect(start.length).toBeGreaterThan(0);
    expect(big.subarray(0, start.length)).toEqual(start);
  });

  it('refuses an unknown coding and a body that would decompress past the limit', () => {
    expect(() => decompressBody(json, 'zstd')).toThrow(/unsupported Content-Encoding "zstd"/);
    const bomb = zlib.gzipSync(Buffer.alloc(MAX_DECODED_BODY_BYTES + 1024));
    expect(() => decompressBody(bomb, 'gzip')).toThrow();
  });
});

describe('utf8Text', () => {
  it('lets go of a character cut in half at the end', () => {
    const text = Buffer.from('héllo 日本');
    expect(utf8Text(text.subarray(0, text.length - 1))).toBe('héllo 日');
  });

  it('gives up on bytes that are not UTF-8', () => {
    expect(utf8Text(Buffer.from([0xff, 0xfe, 0xfd, 0xfc, 0x80, 0x41]))).toBeUndefined();
  });
});

describe('decodeBody', () => {
  it('names the kind from Content-Type', () => {
    expect(decodeBody(json, { 'content-type': 'application/problem+json' })).toEqual({
      kind: 'json',
      text: json.toString(),
    });
    expect(decodeBody(Buffer.from('a=1'), { 'content-type': 'application/x-www-form-urlencoded' }).kind).toBe('form');
    expect(
      decodeBody(Buffer.from('<a/>'), { 'content-type': ['application/xml'] } as unknown as IncomingHttpHeaders).kind,
    ).toBe('text');
    expect(decodeBody(Buffer.from('hi'), { 'content-type': 'text/plain' }).kind).toBe('text');
    expect(decodeBody(Buffer.from([0, 0, 0, 0, 5]), { 'content-type': 'application/grpc+proto' })).toEqual({
      kind: 'grpc',
    });
  });

  it('guesses from the bytes when there is no telling Content-Type', () => {
    expect(decodeBody(json, undefined).kind).toBe('json');
    expect(decodeBody(Buffer.from('plain words'), { 'content-type': 'application/octet-stream' }).kind).toBe('text');
    expect(decodeBody(Buffer.from([1, 2, 3, 4, 5, 6, 0x41]), {})).toEqual({ kind: 'binary' });
  });

  it('decompresses by Content-Encoding first', () => {
    const decoded = decodeBody(zlib.gzipSync(json), { 'content-encoding': 'gzip', 'content-type': 'application/json' });
    expect(decoded).toEqual({ kind: 'json', text: json.toString() });
  });

  it('reports a body that will not decompress as binary, with the reason', () => {
    const decoded = decodeBody(json, { 'content-encoding': 'compress' });
    expect(decoded.kind).toBe('binary');
    expect(decoded.decodeError).toMatch(/compress/);
    expect(decodeBody(Buffer.from('nope'), { 'content-encoding': 'gzip' }).decodeError).toBeDefined();
  });
});
