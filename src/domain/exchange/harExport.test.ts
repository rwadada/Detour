import { describe, expect, it } from 'vitest';
import { exchangesToHar, type HarSourceExchange } from './harExport';

const b64 = (text: string) => Buffer.from(text).toString('base64');

function exchange(overrides: Partial<HarSourceExchange> = {}): HarSourceExchange {
  return {
    id: 'e1',
    method: 'GET',
    url: 'https://api.example.com/users?page=2',
    host: 'api.example.com',
    isSSL: true,
    protocol: 'HTTP/1.1',
    requestHeaders: { accept: 'application/json' },
    requestBodySize: 0,
    startedAt: Date.UTC(2026, 11, 23, 12, 0, 0),
    statusCode: 200,
    statusMessage: 'OK',
    responseHeaders: { 'content-type': 'application/json' },
    responseBody: b64('{"ok":true}'),
    responseBodySize: 11,
    durationMs: 42,
    ...overrides,
  };
}

describe('exchangesToHar', () => {
  it('writes a HAR 1.2 log, the dashboard as its creator unless told otherwise', () => {
    expect(exchangesToHar([]).log).toEqual({
      version: '1.2',
      creator: { name: 'Detour Dashboard', version: '1' },
      entries: [],
    });
    expect(exchangesToHar([], { creator: { name: 'Detour', version: '2.7.0' } }).log.creator).toEqual({
      name: 'Detour',
      version: '2.7.0',
    });
  });

  it('maps an exchange to standard HAR fields, in the order given', () => {
    const har = exchangesToHar([exchange(), exchange({ id: 'e2', startedAt: 0 })]);
    expect(har.log.entries.map((e) => e._detour?.id)).toEqual(['e1', 'e2']);
    expect(har.log.entries[0]).toMatchObject({
      startedDateTime: '2026-12-23T12:00:00.000Z',
      time: 42,
      request: {
        method: 'GET',
        url: 'https://api.example.com/users?page=2',
        httpVersion: 'HTTP/1.1',
        headers: [{ name: 'accept', value: 'application/json' }],
        queryString: [{ name: 'page', value: '2' }],
        headersSize: -1,
        bodySize: 0,
      },
      response: {
        status: 200,
        statusText: 'OK',
        content: { size: 11, mimeType: 'application/json', text: '{"ok":true}' },
      },
      timings: { dns: -1, connect: -1, ssl: -1, send: 0, wait: 42, receive: 0 },
    });
    expect(har.log.entries[0]?.request.postData).toBeUndefined();
  });

  it('keeps a binary body as base64, marked so, rather than garbling it as text', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]).toString('base64');
    const [entry] = exchangesToHar([exchange({ responseHeaders: { 'content-type': 'image/png' }, responseBody: png })])
      .log.entries;
    expect(entry?.response.content).toEqual({ size: 11, mimeType: 'image/png', text: png, encoding: 'base64' });
  });

  it('decodes a UTF-8 request body into postData, keeping the exact bytes in _detour', () => {
    const body = b64('{"name":"渡辺"}');
    const [entry] = exchangesToHar([
      exchange({ method: 'POST', requestHeaders: { 'content-type': 'application/json' }, requestBody: body }),
    ]).log.entries;
    expect(entry?.request.postData).toEqual({ mimeType: 'application/json', text: '{"name":"渡辺"}' });
    expect(entry?._detour?.requestBodyBase64).toBe(body);
  });

  it('writes one header entry per value of a repeated header', () => {
    const [entry] = exchangesToHar([exchange({ responseHeaders: { 'set-cookie': ['a=1', 'b=2'], gone: undefined } })])
      .log.entries;
    expect(entry?.response.headers).toEqual([
      { name: 'set-cookie', value: 'a=1' },
      { name: 'set-cookie', value: 'b=2' },
    ]);
    // No content-type to go by.
    expect(entry?.response.content.mimeType).toBe('application/octet-stream');
  });

  it('folds TLS into connect in the standard timings, and keeps the exact breakdown in _detour', () => {
    const timing = { dnsMs: 3, tcpMs: 5, tlsMs: 7, ttfbMs: 20, transferMs: 4, connectionReused: false };
    const [entry] = exchangesToHar([exchange({ timing })]).log.entries;
    expect(entry?.timings).toEqual({ dns: 3, connect: 12, ssl: 7, send: 0, wait: 20, receive: 4 });
    expect(entry?._detour?.timing).toEqual(timing);
  });

  it('decodes bodies with the base64 decoder it is handed, to the same text', () => {
    const decoded: string[] = [];
    const base64ToBytes = (base64: string) => {
      decoded.push(base64);
      return Buffer.from(base64, 'base64');
    };
    const har = exchangesToHar([exchange()], { base64ToBytes });
    expect(decoded).toEqual([b64('{"ok":true}')]);
    expect(har.log.entries[0]?.response.content.text).toBe('{"ok":true}');
    expect(har).toEqual({ log: { ...exchangesToHar([exchange()]).log } });
  });

  it('tolerates an unparseable URL and a pending exchange', () => {
    const [entry] = exchangesToHar([
      exchange({ url: 'not a url', statusCode: undefined, statusMessage: undefined, responseBody: undefined }),
    ]).log.entries;
    expect(entry?.request.queryString).toEqual([]);
    expect(entry?.response).toMatchObject({ status: 0, statusText: '', content: { size: 11 } });
    expect(entry?.response.content.text).toBeUndefined();
  });
});
