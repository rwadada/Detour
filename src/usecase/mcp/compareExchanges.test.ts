import { describe, expect, it } from 'vitest';
import { createFingerprint } from '../../domain/exchange/redaction';
import type { WireExchange } from '../../domain/exchange/types';
import { compareExchanges } from './compareExchanges';
import type { ViewOptions } from './exchangeView';

const fingerprint = createFingerprint(Buffer.alloc(32, 3));
const redact: ViewOptions = { redact: true, fingerprint };
const b64 = (text: string) => Buffer.from(text).toString('base64');

function wire(overrides: Partial<WireExchange> = {}): WireExchange {
  return {
    id: 'ok',
    method: 'GET',
    url: 'https://api.example.com/v1/items?page=1&token=t1',
    host: 'api.example.com',
    isSSL: true,
    protocol: 'HTTP/1.1',
    requestHeaders: { authorization: 'Bearer same', date: 'Mon', accept: 'application/json' },
    requestBodySize: 0,
    statusCode: 200,
    responseHeaders: { 'content-type': 'application/json', 'x-request-id': 'r1' },
    responseBody: b64('{"items":[1,2],"secret":"s1"}'),
    responseBodySize: 29,
    durationMs: 10,
    startedAt: 1000,
    ...overrides,
  };
}

describe('compareExchanges', () => {
  it('reports method, path, query, header, status and JSON body differences, with volatile headers ignored', () => {
    const base = wire();
    const target = wire({
      id: 'bad',
      method: 'POST',
      url: 'https://api.example.com/v2/items?page=1&token=t2&debug=1',
      requestHeaders: { authorization: 'Bearer other', date: 'Tue' },
      statusCode: 500,
      responseHeaders: { 'content-type': 'application/json', 'x-request-id': 'r2', 'retry-after': '5' },
      responseBody: b64('{"items":[1],"error":"boom","secret":"s1"}'),
      durationMs: 900,
    });
    const result = compareExchanges(base, target, ['Retry-After'], redact);
    expect(result.base.id).toBe('ok');
    expect(result.target.id).toBe('bad');
    expect(result.request.method).toEqual(['GET', 'POST']);
    expect(result.request.path).toEqual(['/v1/items', '/v2/items']);
    expect(result.request.query.added).toEqual([{ name: 'debug', value: '1' }]);
    expect(result.request.query.changed[0]?.name).toBe('token');
    expect(result.request.query.changed[0]?.before).toMatch(/^\[REDACTED len=2 fp=/);
    expect(result.request.headers.removed).toEqual([{ name: 'accept', value: 'application/json' }]);
    expect(result.request.headers.changed[0]?.name).toBe('authorization');
    expect(JSON.stringify(result)).not.toMatch(/Bearer same|Bearer other|t1|t2/);
    expect(result.request.body).toBeUndefined();
    expect(result.response.status).toEqual([200, 500]);
    expect(result.response.headers).toEqual({ added: [], removed: [], changed: [] });
    expect(result.response.body).toEqual({
      json: {
        entries: [
          { path: '$.items[1]', op: 'remove', before: 2 },
          { path: '$.error', op: 'add', after: 'boom' },
        ],
        truncated: false,
      },
    });
    expect(result.durationMs).toEqual([10, 900]);
    expect(result.ignoredHeaders).toContain('retry-after');
    expect(result.ignoredHeaders).toContain('date');
  });

  it('reports nothing for two identical exchanges', () => {
    const result = compareExchanges(wire(), wire({ id: 'same' }), [], redact);
    expect(result.request).toEqual({
      query: { added: [], removed: [], changed: [] },
      headers: { added: [], removed: [], changed: [] },
    });
    expect(result.response).toEqual({ headers: { added: [], removed: [], changed: [] } });
  });

  it('falls back to sizes and fingerprints for bodies that are not both JSON', () => {
    const result = compareExchanges(
      wire({ requestHeaders: { 'content-type': 'text/plain' }, requestBody: b64('one'), requestBodySize: 3 }),
      wire({ requestHeaders: { 'content-type': 'text/plain' }, requestBodySize: 0, responseBody: b64('{broken') }),
      [],
      redact,
    );
    expect(result.request.body).toMatchObject({ textChanged: true, kinds: ['text', 'text'], sizes: [3, 0] });
    expect((result.request.body as { fingerprints: string[] }).fingerprints[1]).toBe('');
    expect(result.response.body).toMatchObject({ textChanged: true, kinds: ['json', 'json'] });
  });

  it('compares URLs that do not parse as whole strings, and a missing status as null', () => {
    const result = compareExchanges(
      wire({ url: '/relative' }),
      wire({ url: '/other', statusCode: undefined, durationMs: undefined }),
      [],
      { redact: false, fingerprint },
    );
    expect(result.request.path).toEqual(['/relative', '/other']);
    expect(result.response.status).toEqual([200, null]);
    expect(result.durationMs).toEqual([10, null]);
    const same = compareExchanges(wire({ url: '/x' }), wire({ url: '/x' }), [], redact);
    expect(same.request.path).toBeUndefined();
  });
});
