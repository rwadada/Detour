import { describe, expect, it } from 'vitest';
import { compileFilterQuery, type FilterableExchange } from './filterExpression';
import type { CapturedExchange, WireExchange } from './types';

const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

/** Wire-shaped (base64 bodies), as the dashboard holds them. */
function exchange(overrides: Partial<WireExchange> = {}): WireExchange {
  return {
    id: 'e',
    method: 'GET',
    url: 'https://api.example.com/v1/users?id=7',
    host: 'api.example.com',
    isSSL: true,
    protocol: 'HTTP/1.1',
    requestHeaders: { accept: 'application/json', authorization: 'Bearer abc' },
    requestBodySize: 0,
    startedAt: 0,
    statusCode: 200,
    responseHeaders: { 'content-type': 'application/json; charset=utf-8' },
    responseBodySize: 2048,
    durationMs: 120,
    ...overrides,
  };
}

const matches = (query: string, e: FilterableExchange = exchange()) => compileFilterQuery(query)(e);

describe('compileFilterQuery', () => {
  describe('plain text (backwards compatible URL search)', () => {
    it('matches everything for an empty or blank query', () => {
      expect(matches('')).toBe(true);
      expect(matches('   ')).toBe(true);
    });

    it('is a case-insensitive URL substring match', () => {
      expect(matches('API.example')).toBe(true);
      expect(matches('nope')).toBe(false);
    });

    it('keeps spaces inside a plain query as part of the substring, as before', () => {
      const e = exchange({ url: 'http://x.test/a b' });
      expect(matches('a b', e)).toBe(true);
      expect(matches('a c', e)).toBe(false);
    });

    it('does not mistake a URL or host:port for an expression', () => {
      expect(matches('https://api.example.com/v1')).toBe(true);
      expect(matches('localhost:3000', exchange({ url: 'http://localhost:3000/x' }))).toBe(true);
    });
  });

  describe('keys', () => {
    it('status: exact code, class, and comparison', () => {
      const e = exchange({ statusCode: 404 });
      expect(matches('status:404', e)).toBe(true);
      expect(matches('status:4xx', e)).toBe(true);
      expect(matches('status:5xx', e)).toBe(false);
      expect(matches('status:>=400', e)).toBe(true);
      expect(matches('status:<400', e)).toBe(false);
    });

    it('status: never matches a pending exchange', () => {
      const pending = exchange({ statusCode: undefined });
      expect(matches('status:4xx', pending)).toBe(false);
      expect(matches('-status:4xx', pending)).toBe(true);
    });

    it('host: and method: and url:', () => {
      expect(matches('host:example.com')).toBe(true);
      expect(matches('host:other.com')).toBe(false);
      expect(matches('method:get')).toBe(true);
      expect(matches('method:GE')).toBe(false); // exact, unlike host/url
      expect(matches('url:/v1/users')).toBe(true);
    });

    it('type: matches the response Content-Type', () => {
      expect(matches('type:json')).toBe(true);
      expect(matches('type:html')).toBe(false);
    });

    it('header: presence, value, and the request/response variants', () => {
      expect(matches('header:authorization')).toBe(true);
      expect(matches('header:Authorization=bearer')).toBe(true);
      expect(matches('header:authorization=basic')).toBe(false);
      expect(matches('header:x-missing')).toBe(false);
      expect(matches('reqheader:content-type')).toBe(false);
      expect(matches('resheader:content-type=utf-8')).toBe(true);
      expect(matches('header:set-cookie', exchange({ responseHeaders: { 'set-cookie': ['a=1', 'b=2'] } }))).toBe(true);
    });

    it('body: searches decoded request and response bodies, UTF-8 aware', () => {
      const e = exchange({ requestBody: b64('{"q":"検索"}'), responseBody: b64('{"error_code":42}') });
      expect(matches('body:error_code', e)).toBe(true);
      expect(matches('resbody:error_code', e)).toBe(true);
      expect(matches('reqbody:error_code', e)).toBe(false);
      expect(matches('reqbody:検索', e)).toBe(true);
      expect(matches('body:error_code', exchange())).toBe(false); // no captured body
    });

    it('duration: and size: comparisons, size with units', () => {
      expect(matches('duration:>100')).toBe(true);
      expect(matches('duration:>1000')).toBe(false);
      expect(matches('duration:>1000', exchange({ durationMs: undefined }))).toBe(false);
      expect(matches('size:>=2kb')).toBe(true);
      expect(matches('size:<1k')).toBe(false);
      expect(matches('size:2048')).toBe(true);
    });

    it('process:, rule: and proto:', () => {
      const e = exchange({ clientProcess: { pid: 1, name: 'Safari' }, ruleName: 'mock-users', protocol: 'HTTP/2' });
      expect(matches('process:safari', e)).toBe(true);
      expect(matches('rule:mock', e)).toBe(true);
      expect(matches('proto:http2', e)).toBe(true);
      expect(matches('proto:2', e)).toBe(true);
      expect(matches('proto:http1', e)).toBe(false);
      // HTTP/1.1 is selectable by its major version as well as in full.
      const h1 = exchange({ protocol: 'HTTP/1.1' });
      for (const q of ['proto:1', 'proto:1.1', 'proto:http1', 'proto:http/1.1']) expect(matches(q, h1)).toBe(true);
      expect(matches('proto:2', h1)).toBe(false);
      expect(matches('proto:http', h1)).toBe(false); // nothing to compare: literal URL text, not "match all"
    });
  });

  describe('combining terms', () => {
    it('ANDs terms, and mixes them with plain words', () => {
      expect(matches('status:2xx host:example users')).toBe(true);
      expect(matches('status:2xx host:example orders')).toBe(false);
    });

    it('negates a term with a leading -', () => {
      expect(matches('-method:OPTIONS')).toBe(true);
      expect(matches('-method:GET')).toBe(false);
      expect(matches('status:2xx -header:x-missing')).toBe(true);
    });

    it('keeps a quoted value together', () => {
      const e = exchange({ responseBody: b64('hello big world') });
      expect(matches('body:"big world"', e)).toBe(true);
      expect(matches('body:"big  world"', e)).toBe(false);
    });
  });

  describe('review follow-ups', () => {
    it('negates a plain word alongside a key, but keeps a lone -word literal', () => {
      expect(matches('status:2xx -analytics')).toBe(true);
      expect(matches('status:2xx -users')).toBe(false);
      expect(matches('-api', exchange({ url: 'https://x.test/my-api/1' }))).toBe(true);
      expect(matches('-api')).toBe(false);
    });

    it('unquotes a lone quoted plain query', () => {
      expect(matches('"v1/users"')).toBe(true);
      expect(matches('"v1/orders"')).toBe(false);
    });

    it('strips the opening quote of a not-yet-closed quoted value (mid-typing)', () => {
      const e = exchange({ responseBody: b64('an error_code here') });
      expect(matches('body:"error', e)).toBe(true);
      expect(matches('body:"error_code"', e)).toBe(true);
    });

    it('unquotes a quoted header value after =', () => {
      expect(matches('header:authorization="Bearer abc"')).toBe(true);
      expect(matches('header:authorization="Bearer zzz"')).toBe(false);
    });

    it('never dips to nothing while a status or comparison is being typed', () => {
      const e = exchange({ statusCode: 404 });
      expect(matches('status:4', e)).toBe(true); // prefix of a code
      expect(matches('status:40', e)).toBe(true);
      expect(matches('status:5', e)).toBe(false);
      expect(matches('status:4x', e)).toBe(true); // class in progress
      expect(matches('duration:>')).toBe(true); // operator only: ignored
      expect(matches('size:>=')).toBe(true);
    });

    it('status:pending matches an in-flight exchange only', () => {
      expect(matches('status:pending', exchange({ statusCode: undefined }))).toBe(true);
      expect(matches('status:pending')).toBe(false);
    });
  });

  describe('forgiving input', () => {
    it('ignores a key with no value yet (still typing)', () => {
      expect(matches('status:')).toBe(true);
      expect(matches('status: host:example')).toBe(true);
    });

    it('falls back to literal URL text for an unusable value', () => {
      expect(matches('duration:abc')).toBe(false);
      expect(matches('duration:abc', exchange({ url: 'https://x/duration:abc' }))).toBe(true);
    });

    it('treats unknown keys as plain text', () => {
      expect(matches('foo:bar', exchange({ url: 'https://x/?foo:bar' }))).toBe(true);
      expect(matches('foo:bar')).toBe(false);
    });
  });

  describe('shared between the server and the dashboard', () => {
    // Passing a `CapturedExchange` and a `WireExchange` to the same predicate below is also the
    // compile-time check that both shapes satisfy `FilterableExchange`.
    it('searches raw Buffer bodies (server side) the same way as base64 ones (wire side)', () => {
      const wire = exchange({ requestBody: b64('{"q":"検索"}'), responseBody: b64('{"error_code":42}') });
      const raw: CapturedExchange = {
        ...wire,
        requestBody: Buffer.from('{"q":"検索"}', 'utf8'),
        responseBody: Buffer.from('{"error_code":42}', 'utf8'),
      };
      for (const query of ['body:error_code', 'resbody:error_code', 'reqbody:検索', 'reqbody:error_code']) {
        expect(matches(query, raw)).toBe(matches(query, wire));
      }
      expect(matches('reqbody:検索', raw)).toBe(true);
    });

    it('treats base64 that does not decode as an empty body rather than throwing', () => {
      expect(matches('body:x', exchange({ responseBody: '%%%not base64%%%' }))).toBe(false);
    });
  });
});
