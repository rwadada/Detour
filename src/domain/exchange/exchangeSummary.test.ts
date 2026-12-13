import type { IncomingHttpHeaders } from 'node:http';
import { describe, expect, it } from 'vitest';
import { toExchangeSummary } from './exchangeSummary';
import type { CapturedExchange } from './types';

const BASE: CapturedExchange = {
  id: 'ex-1',
  method: 'GET',
  url: 'https://api.example.com/widgets',
  host: 'api.example.com',
  isSSL: true,
  protocol: 'HTTP/1.1',
  requestHeaders: { authorization: 'Bearer secret' },
  requestBodySize: 0,
  responseBodySize: 12,
  startedAt: 1000,
};

describe('toExchangeSummary', () => {
  it('keeps only the summary fields, and leaves absent ones out instead of setting them to undefined', () => {
    const summary = toExchangeSummary(BASE);
    expect(summary).toEqual({
      id: 'ex-1',
      startedAt: 1000,
      method: 'GET',
      url: 'https://api.example.com/widgets',
      host: 'api.example.com',
      protocol: 'HTTP/1.1',
      requestBodySize: 0,
      responseBodySize: 12,
    });
    expect(Object.keys(summary)).not.toContain('statusCode');
    expect(JSON.stringify(summary)).not.toContain('secret');
  });

  it('carries the optional fields that are set', () => {
    const summary = toExchangeSummary({
      ...BASE,
      statusCode: 502,
      durationMs: 40,
      error: 'upstream reset',
      // A repeated Content-Type, as a misbehaving server can send: the first one counts.
      responseHeaders: { 'content-type': ['application/json', 'text/plain'] } as unknown as IncomingHttpHeaders,
      ruleName: 'mock it',
      replayOf: 'ex-0',
      passthrough: true,
      clientProcess: { pid: 42, name: 'Safari' },
    });
    expect(summary).toMatchObject({
      statusCode: 502,
      durationMs: 40,
      error: 'upstream reset',
      contentType: 'application/json',
      ruleName: 'mock it',
      replayOf: 'ex-0',
      passthrough: true,
      clientProcess: 'Safari',
    });
  });
});
