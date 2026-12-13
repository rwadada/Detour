import { describe, expect, it } from 'vitest';
import { pageNewestFirst } from '../../domain/exchange/exchangePage';
import type { ExchangeSummary } from '../../domain/exchange/exchangeSummary';
import { createFingerprint } from '../../domain/exchange/redaction';
import type { ControlApi, ExchangeSearch, SessionHealth } from './controlApi';
import { decodeCursor, encodeCursor, InvalidCursorError, searchExchanges } from './searchExchanges';

const view = { redact: true, fingerprint: createFingerprint(Buffer.alloc(32, 1)) };

const summary = (id: string, startedAt: number): ExchangeSummary => ({
  id,
  startedAt,
  method: 'GET',
  url: `https://e.test/${id}?api_key=k`,
  host: 'e.test',
  protocol: 'HTTP/1.1',
  requestBodySize: 0,
  responseBodySize: 0,
});

function fakeApi(live: ExchangeSummary[], history: ExchangeSummary[] | undefined) {
  const calls: ExchangeSearch[] = [];
  const health: SessionHealth = {
    version: '1',
    pid: 1,
    proxyPort: 8080,
    controlPort: 9,
    intercept: { enabled: true },
    focus: { hosts: [] },
    persist: history !== undefined,
    backlog: {
      count: live.length,
      capacity: 500,
      oldestStartedAt: live.length ? Math.min(...live.map((s) => s.startedAt)) : null,
    },
  };
  const api: ControlApi = {
    health: async () => health,
    getExchange: async () => {
      throw new Error('unused');
    },
    searchExchanges: async (params) => {
      calls.push(params);
      const rows = params.source === 'live' ? live : (history ?? []);
      const page = pageNewestFirst(rows, {
        matches: () => true,
        limit: params.limit,
        scanLimit: 1e6,
        before: params.before,
      });
      return {
        exchanges: page.items,
        hasMore: page.hasMore,
        ...(page.next ? { next: { before: page.next.startedAt, beforeId: page.next.id } } : {}),
      };
    },
  };
  return { api, calls };
}

const ids = (items: ExchangeSummary[]) => items.map((i) => i.id);

describe('cursor encoding', () => {
  it('round-trips, and refuses anything it did not hand out', () => {
    const cursor = { source: 'history' as const, before: 12, beforeId: 'x' };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    expect(() => decodeCursor('!!!')).toThrow(InvalidCursorError);
    expect(() => decodeCursor(Buffer.from('[1,2]').toString('base64url'))).toThrow(InvalidCursorError);
    expect(() => decodeCursor(Buffer.from('["web",1,"x"]').toString('base64url'))).toThrow(InvalidCursorError);
    expect(() => decodeCursor(Buffer.from('["live","1","x"]').toString('base64url'))).toThrow(InvalidCursorError);
    expect(() => decodeCursor(Buffer.from('["live",1,2]').toString('base64url'))).toThrow(InvalidCursorError);
  });
});

describe('searchExchanges', () => {
  const live = [summary('l3', 300), summary('l2', 200), summary('l1', 150)];
  const history = [...live, summary('h2', 100), summary('h1', 50)];

  it('searches the live backlog only when no history is kept, with redacted URLs and where it ends', async () => {
    const { api, calls } = fakeApi(live, undefined);
    const result = await searchExchanges(api, { query: 'status:5xx', since: 1, until: 999, limit: 2 }, view);
    expect(ids(result.items)).toEqual(['l3', 'l2']);
    expect(result.items[0]?.url).toMatch(/api_key=\[REDACTED/);
    expect(result.source).toBe('live');
    expect(result.oldestAvailable).toBe(150);
    expect(calls[0]).toEqual({ source: 'live', limit: 2, q: 'status:5xx', since: 1, until: 999 });
    const rest = await searchExchanges(api, { cursor: result.nextCursor!, limit: 2 }, view);
    expect(ids(rest.items)).toEqual(['l1']);
    expect(rest.nextCursor).toBeUndefined();
  });

  it('carries on from the live backlog into the history in auto mode, without repeating anything', async () => {
    const { api, calls } = fakeApi(live, history);
    const first = await searchExchanges(api, { limit: 4 }, view);
    expect(ids(first.items)).toEqual(['l3', 'l2', 'l1', 'h2']);
    expect(first.source).toBe('live+history');
    expect(calls[1]).toMatchObject({ source: 'history', limit: 1, before: { startedAt: 150, id: '' } });
    const second = await searchExchanges(api, { limit: 4, cursor: first.nextCursor! }, view);
    expect(ids(second.items)).toEqual(['h1']);
    expect(second.source).toBe('history');
    expect(second.nextCursor).toBeUndefined();
  });

  it('pages the live backlog first in auto mode while it has more', async () => {
    const { api } = fakeApi(live, history);
    const first = await searchExchanges(api, { limit: 2 }, view);
    expect(ids(first.items)).toEqual(['l3', 'l2']);
    expect(first.source).toBe('live');
    expect(first.oldestAvailable).toBeUndefined();
  });

  it('hands out a history cursor when the live page ends exactly at the backlog end', async () => {
    const { api } = fakeApi(live, history);
    const first = await searchExchanges(api, { limit: 3 }, view);
    expect(ids(first.items)).toEqual(['l3', 'l2', 'l1']);
    const next = await searchExchanges(api, { limit: 3, cursor: first.nextCursor! }, view);
    expect(ids(next.items)).toEqual(['h2', 'h1']);
  });

  it('goes straight to the history when the live backlog is empty', async () => {
    const { api } = fakeApi([], [summary('h1', 50)]);
    const result = await searchExchanges(api, {}, view);
    expect(ids(result.items)).toEqual(['h1']);
    expect(result.source).toBe('history');
  });

  it('searches only the history, or only the live backlog, when asked', async () => {
    const { api } = fakeApi(live, history);
    const fromHistory = await searchExchanges(api, { source: 'history', limit: 10 }, view);
    expect(ids(fromHistory.items)).toEqual(['l3', 'l2', 'l1', 'h2', 'h1']);
    expect(fromHistory.source).toBe('history');
    const liveOnly = await searchExchanges(api, { source: 'live', limit: 10 }, view);
    expect(ids(liveOnly.items)).toEqual(['l3', 'l2', 'l1']);
    expect(liveOnly.oldestAvailable).toBe(150);
  });

  it('caps the page size', async () => {
    const many = Array.from({ length: 150 }, (_, i) => summary(`x${i}`, i));
    const { calls, api } = fakeApi(many, undefined);
    await searchExchanges(api, { limit: 1000 }, view);
    expect(calls[0]?.limit).toBe(100);
  });
});
