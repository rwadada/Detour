import type { IncomingHttpHeaders } from 'node:http';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createFingerprint } from '../../domain/exchange/redaction';
import type { WireExchange } from '../../domain/exchange/types';
import { viewExchange, viewHeaders, viewUrl, type ViewOptions } from './exchangeView';

const fingerprint = createFingerprint(Buffer.alloc(32, 7));
const redact: ViewOptions = { redact: true, fingerprint };
const plain: ViewOptions = { redact: false, fingerprint };
const b64 = (text: string | Buffer) => Buffer.from(text).toString('base64');

function wire(overrides: Partial<WireExchange> = {}): WireExchange {
  return {
    id: 'ex-1',
    method: 'POST',
    url: 'https://api.example.com/login?access_token=abc123&page=2',
    host: 'api.example.com',
    isSSL: true,
    protocol: 'HTTP/1.1',
    requestHeaders: { authorization: 'Bearer s3cret', 'content-type': 'application/json' },
    requestBody: b64('{"user":"ann","password":"hunter2"}'),
    requestBodySize: 35,
    responseBodySize: 0,
    startedAt: 1000,
    ...overrides,
  };
}

describe('viewUrl / viewHeaders', () => {
  it('redacts credential query values and headers, and URL-valued headers', () => {
    expect(viewUrl(wire().url, redact)).toMatch(/access_token=\[REDACTED len=6 fp=[0-9a-f]{8}\]&page=2/);
    expect(viewUrl(wire().url, plain)).toBe(wire().url);
    const headers = viewHeaders(
      {
        authorization: 'Bearer s3cret',
        location: 'https://x.test/cb?code=xyz',
        referer: ['https://r.test/?token=t'],
      } as unknown as IncomingHttpHeaders,
      redact,
    );
    expect(headers.authorization).toMatch(/^Bearer \[REDACTED len=6 fp=/);
    expect(headers.location).toMatch(/code=\[REDACTED/);
    expect((headers.referer as string[])[0]).toMatch(/token=\[REDACTED/);
    expect(viewHeaders({ authorization: 'x' }, plain)).toEqual({ authorization: 'x' });
    expect(viewHeaders(undefined, redact)).toEqual({});
  });
});

describe('viewExchange', () => {
  it('shows the request with redacted headers and a redacted, pretty-printed JSON body', () => {
    const view = viewExchange(wire(), 'live', { parts: ['request'], maxBodyChars: 8000 }, redact);
    expect(view.source).toBe('live');
    expect(view.summary.url).toContain('[REDACTED');
    expect(view.request?.headers.authorization).toContain('[REDACTED');
    expect(view.request?.body).toMatchObject({
      kind: 'json',
      size: 35,
      captureTruncated: false,
      outputTruncated: false,
    });
    expect(view.request?.body?.text).toContain('\n  "user": "ann"');
    expect(view.request?.body?.text).not.toContain('hunter2');
    expect(view.response).toBeUndefined();
    expect(view.timing).toBeUndefined();
  });

  it('shows everything as captured with redaction off', () => {
    const view = viewExchange(wire(), 'history', { parts: ['request'], maxBodyChars: 8000 }, plain);
    expect(view.request?.body?.text).toContain('hunter2');
    expect(view.request?.headers.authorization).toBe('Bearer s3cret');
  });

  it('decodes a compressed response, cuts it to maxBodyChars, and adds timing and certificate when asked', () => {
    const text = `"${'y'.repeat(50)}"`;
    const exchange = wire({
      statusCode: 200,
      statusMessage: 'OK',
      responseHeaders: { 'content-encoding': 'gzip', 'content-type': 'application/json' },
      responseBody: zlib.gzipSync(text).toString('base64'),
      responseBodySize: 99,
      responseBodyTruncated: true,
      timing: { ttfbMs: 5 },
      certificate: { subject: 'CN=api.example.com' } as WireExchange['certificate'],
    });
    const view = viewExchange(
      exchange,
      'live',
      { parts: ['response', 'timing', 'certificate'], maxBodyChars: 10 },
      redact,
    );
    expect(view.request).toBeUndefined();
    expect(view.response).toMatchObject({ statusCode: 200, statusMessage: 'OK' });
    expect(view.response?.body).toMatchObject({
      kind: 'json',
      text: `"${'y'.repeat(9)}`,
      size: 99,
      captureTruncated: true,
      outputTruncated: true,
    });
    expect(view.timing).toEqual({ ttfbMs: 5 });
    expect(view.certificate).toEqual({ subject: 'CN=api.example.com' });
  });

  it('describes bodies it cannot show as text', () => {
    const exchange = wire({
      requestBody: undefined,
      requestBodySize: 12,
      statusCode: 200,
      responseHeaders: { 'content-encoding': 'zstd' },
      responseBody: b64('whatever'),
      responseBodySize: 8,
    });
    const view = viewExchange(exchange, 'live', { parts: ['request', 'response'], maxBodyChars: 100 }, redact);
    expect(view.request?.body).toEqual({
      kind: 'binary',
      size: 12,
      captureTruncated: true,
      outputTruncated: false,
      fingerprint: '',
    });
    expect(view.response?.body?.kind).toBe('binary');
    expect(view.response?.body?.text).toBeUndefined();
    expect(view.response?.body?.decodeError).toMatch(/zstd/);
  });

  it('leaves out an empty body, and a response that has not arrived', () => {
    const view = viewExchange(
      wire({ requestBody: undefined, requestBodySize: 0 }),
      'live',
      { parts: ['request', 'response', 'timing', 'certificate'], maxBodyChars: 100 },
      redact,
    );
    expect(view.request).toEqual({ headers: expect.any(Object) });
    expect(view.response).toBeUndefined();
  });

  it('withholds a body it cannot redact field by field, and redacts JSON it sniffed without a JSON Content-Type', () => {
    const textBody = wire({
      requestHeaders: { 'content-type': 'text/plain' },
      requestBody: b64('password=hunter2'),
      requestBodySize: 16,
    });
    const text = viewExchange(textBody, 'live', { parts: ['request'], maxBodyChars: 100 }, redact);
    expect(text.request?.body).toEqual({
      kind: 'text',
      size: 16,
      captureTruncated: false,
      outputTruncated: false,
      fingerprint: fingerprint(b64('password=hunter2')),
      withheld: true,
    });
    const off = viewExchange(textBody, 'live', { parts: ['request'], maxBodyChars: 100 }, plain);
    expect(off.request?.body).toMatchObject({ kind: 'text', text: 'password=hunter2' });
    expect(off.request?.body?.withheld).toBeUndefined();
    const sniffed = viewExchange(
      wire({ requestHeaders: { 'content-type': 'application/octet-stream' } }),
      'live',
      { parts: ['request'], maxBodyChars: 1000 },
      redact,
    );
    expect(sniffed.request?.body?.kind).toBe('json');
    expect(sniffed.request?.body?.text).not.toContain('hunter2');
    const form = viewExchange(
      wire({
        requestHeaders: { 'content-type': 'application/x-www-form-urlencoded' },
        requestBody: b64('user=ann&password=hunter2'),
        requestBodySize: 25,
      }),
      'live',
      { parts: ['request'], maxBodyChars: 1000 },
      redact,
    );
    expect(form.request?.body?.text).toMatch(/^user=ann&password=\[REDACTED/);
  });

  it('keeps JSON that does not parse as it was', () => {
    const view = viewExchange(
      wire({ requestBody: b64('{not json'), requestBodySize: 9 }),
      'live',
      { parts: ['request'], maxBodyChars: 100 },
      plain,
    );
    expect(view.request?.body?.text).toBe('{not json');
  });

  it('redacts a multipart upload by its parts, with its binary file shown as a size', () => {
    const body = Buffer.concat([
      Buffer.from('--b\r\nContent-Disposition: form-data; name="access_token"\r\n\r\nt0k\r\n'),
      Buffer.from('--b\r\nContent-Disposition: form-data; name="caption"\r\n\r\nhi\r\n'),
      Buffer.from('--b\r\nContent-Disposition: form-data; name="photo"; filename="a.jpg"\r\n\r\n'),
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
      Buffer.from('\r\n--b--\r\n'),
    ]);
    const exchange = wire({
      requestHeaders: { 'content-type': 'multipart/form-data; boundary=b' },
      requestBody: b64(body),
      requestBodySize: body.length,
    });
    const view = viewExchange(exchange, 'live', { parts: ['request'], maxBodyChars: 1000 }, redact);
    expect(view.request?.body?.kind).toBe('multipart');
    expect(view.request?.body?.withheld).toBeUndefined();
    const text = view.request?.body?.text ?? '';
    expect(text).not.toContain('t0k');
    expect(text).toMatch(/name="access_token"\r\n\r\n\[REDACTED len=3 fp=[0-9a-f]{8}\]\r\n/);
    expect(text).toContain('name="caption"\r\n\r\nhi\r\n');
    expect(text).toMatch(/filename="a\.jpg"\r\n\r\n\[WITHHELD len=\d+ fp=[0-9a-f]{8}\]\r\n--b--/);
    const off = viewExchange(exchange, 'live', { parts: ['request'], maxBodyChars: 1000 }, plain);
    expect(off.request?.body?.text).toContain('t0k');
    expect(off.request?.body?.text).toContain('filename="a.jpg"\r\n\r\n[binary, 6 bytes]\r\n');
  });

  it('redacts the JSON data of an event stream, and withholds an HTML response', () => {
    const stream = wire({
      statusCode: 200,
      responseHeaders: { 'content-type': 'text/event-stream' },
      responseBody: b64('event: done\ndata: {"session_id":"s1","text":"ok"}\n\n'),
      responseBodySize: 50,
    });
    const view = viewExchange(stream, 'live', { parts: ['response'], maxBodyChars: 1000 }, redact);
    expect(view.response?.body?.text).toMatch(
      /^event: done\ndata: \{"session_id":"\[REDACTED len=2 fp=[0-9a-f]{8}\]","text":"ok"\}\n\n$/,
    );
    const html = wire({
      statusCode: 502,
      responseHeaders: { 'content-type': 'text/html' },
      responseBody: b64('<input name="csrf" value="x">'),
      responseBodySize: 29,
    });
    const htmlView = viewExchange(html, 'live', { parts: ['response'], maxBodyChars: 1000 }, redact);
    expect(htmlView.response?.body).toMatchObject({ kind: 'text', withheld: true });
    expect(htmlView.response?.body?.text).toBeUndefined();
  });
});
