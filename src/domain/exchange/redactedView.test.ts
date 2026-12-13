import { describe, expect, it } from 'vitest';
import { compileFilterQuery } from './filterExpression';
import { redactedBodyText, redactedFilterView, redactedHeaders } from './redactedView';
import { createFingerprint, redactedMarker } from './redaction';
import type { CapturedExchange } from './types';

const fp = createFingerprint(new Uint8Array(32).fill(3));

const exchange = (over: Partial<CapturedExchange> = {}): CapturedExchange => ({
  id: 'x',
  method: 'POST',
  url: 'https://api.test/cb?code=c0de&page=1',
  host: 'api.test',
  isSSL: true,
  protocol: 'HTTP/1.1',
  requestHeaders: { authorization: 'Bearer t0k', referer: 'https://app.test/?token=r3f' },
  requestBodySize: 0,
  startedAt: 1,
  statusCode: 200,
  responseHeaders: { 'content-type': 'application/json' },
  responseBodySize: 0,
  ...over,
});

describe('redactedHeaders', () => {
  it('redacts credentials and the sensitive query values of URL-valued headers', () => {
    expect(redactedHeaders(exchange().requestHeaders, fp)).toEqual({
      authorization: `Bearer ${redactedMarker('t0k', fp)}`,
      referer: `https://app.test/?token=${redactedMarker('r3f', fp)}`,
    });
  });
});

describe('redactedBodyText', () => {
  it('redacts JSON and withholds text it cannot redact', () => {
    expect(redactedBodyText(Buffer.from('{"secret":"s"}'), { 'content-type': 'application/json' }, fp)).toEqual({
      kind: 'json',
      text: JSON.stringify({ secret: redactedMarker('s', fp) }),
    });
    expect(redactedBodyText(Buffer.from('hello'), { 'content-type': 'text/plain' }, fp)).toEqual({
      kind: 'text',
      withheld: true,
    });
    expect(redactedBodyText(Buffer.from([0, 1, 2, 0xff]), undefined, fp)).toEqual({ kind: 'binary' });
  });
});

describe('redactedFilterView', () => {
  it('shows a filter the exchange as redaction leaves it', () => {
    const e = exchange({
      requestBody: Buffer.from('{"password":"hunter2","user":"ann"}'),
      requestHeaders: { 'content-type': 'application/json', authorization: 'Bearer t0k' },
      responseHeaders: { 'content-type': 'text/html' },
      responseBody: Buffer.from('<p>secret page</p>'),
    });
    const view = redactedFilterView(e, fp);
    const matches = (q: string) => compileFilterQuery(q)(view);
    expect(view.url).toBe(`https://api.test/cb?code=${redactedMarker('c0de', fp)}&page=1`);
    expect(matches('url:page=1')).toBe(true);
    expect(matches('url:c0de')).toBe(false);
    expect(matches('reqbody:ann')).toBe(true);
    expect(matches('reqbody:hunter2')).toBe(false);
    expect(matches('resbody:secret')).toBe(false);
    expect(matches('header:authorization=t0k')).toBe(false);
    expect(matches('type:html method:POST status:200 host:api.test')).toBe(true);
  });

  it('decodes and redacts a body only when a term reads it, and only once', () => {
    let reads = 0;
    const body = Buffer.from('{"a":1}');
    const e = exchange({ responseHeaders: { 'content-type': 'application/json' } });
    Object.defineProperty(e, 'responseBody', {
      get: () => {
        reads++;
        return body;
      },
    });
    const view = redactedFilterView(e, fp);
    expect(compileFilterQuery('status:200')(view)).toBe(true);
    expect(reads).toBe(0);
    expect(compileFilterQuery('resbody:"a"')(view)).toBe(true);
    expect(compileFilterQuery('body:1')(view)).toBe(true);
    expect(reads).toBe(1);
    expect(view.requestBody).toBeUndefined();
  });
});
