import { describe, expect, it } from 'vitest';
import { createFingerprint } from '../../domain/exchange/redaction';
import type { WireExchange } from '../../domain/exchange/types';
import { ControlApiError, ControlUnavailableError, type ControlApi, type SessionHealth } from './controlApi';
import { createMcpTools } from './tools';

const fingerprint = createFingerprint(Buffer.alloc(32, 9));

const HEALTH: SessionHealth = {
  version: '2.6.0',
  pid: 42,
  proxyPort: 8080,
  dashboardPort: 8081,
  controlPort: 9000,
  intercept: { enabled: true },
  focus: { hosts: [] },
  persist: true,
  backlog: { count: 1, capacity: 500, oldestStartedAt: 1000, oldestId: 'a' },
};

const exchange = (id: string, status: number): WireExchange => ({
  id,
  method: 'GET',
  url: 'https://api.example.com/x',
  host: 'api.example.com',
  isSSL: true,
  protocol: 'HTTP/1.1',
  requestHeaders: { authorization: 'Bearer abc' },
  requestBodySize: 0,
  statusCode: status,
  responseHeaders: { 'content-type': 'application/json' },
  responseBody: Buffer.from(`{"status":${status}}`).toString('base64'),
  responseBodySize: 14,
  timing: { ttfbMs: 3 },
  startedAt: 1000,
});

function fakeApi(overrides: Partial<ControlApi> = {}): ControlApi {
  return {
    health: async () => HEALTH,
    searchExchanges: async (params) => ({
      exchanges: [],
      hasMore: false,
      ...(params.redacted ? { matched: 'redacted' as const } : {}),
    }),
    getExchange: async (id) => {
      if (id === 'missing') throw new ControlApiError(404, 'No exchange with id "missing"');
      return { exchange: exchange(id, id === 'bad' ? 500 : 200), source: 'live' };
    },
    ...overrides,
  };
}

const parse = (result: { content: Array<{ text: string }> }) => JSON.parse(result.content.at(-1)!.text);

describe('createMcpTools', () => {
  it('defines four read-only tools with closed input schemas', () => {
    const tools = createMcpTools({ api: fakeApi(), redact: true, fingerprint });
    expect(tools.definitions.map((t) => t.name)).toEqual([
      'status',
      'search_exchanges',
      'get_exchange',
      'compare_exchanges',
    ]);
    for (const tool of tools.definitions) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
      expect(tool.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
    }
    expect(tools.call('replay', {})).toBeUndefined();
  });

  it('status reports the session and warns about what limits it', async () => {
    const api = fakeApi({
      health: async () => ({
        ...HEALTH,
        persist: false,
        intercept: { enabled: false },
        focus: { hosts: ['*.example.com'] },
      }),
    });
    const result = await createMcpTools({ api, redact: false, fingerprint }).call('status', {})!;
    expect(result.isError).toBeUndefined();
    expect(result.content[0]?.text).toMatch(/Redaction is OFF/);
    const data = parse(result);
    expect(data).toMatchObject({ connected: true, pid: 42, controlPort: 9000, redaction: 'off' });
    const warnings = data.warnings as string[];
    expect(warnings).toHaveLength(4);
    expect(warnings[0]).toContain('--persist');
    expect(warnings[1]).toContain('Intercept is off');
    expect(warnings[2]).toContain('Focus is on: only *.example.com');
    expect(warnings[3]).toContain('Redaction is OFF');
    const quiet = parse(await createMcpTools({ api: fakeApi(), redact: true, fingerprint }).call('status', undefined)!);
    expect(quiet.warnings).toEqual([]);
  });

  it('status says how to start Detour when it is not reachable, without failing', async () => {
    const api = fakeApi({
      health: async () => {
        throw new ControlUnavailableError('Detour is not running on port 8080.');
      },
    });
    const result = await createMcpTools({ api, redact: true, fingerprint }).call('status', {})!;
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toEqual({
      connected: false,
      problem: 'Detour is not running on port 8080.',
      redaction: 'on',
    });
  });

  it('other tools report an unreachable Detour or an API error as a tool error', async () => {
    const api = fakeApi({
      health: async () => {
        throw new ControlUnavailableError('start it with --control-port 0');
      },
    });
    const tools = createMcpTools({ api, redact: true, fingerprint });
    const search = await tools.call('search_exchanges', {})!;
    expect(search).toEqual({ content: [{ type: 'text', text: 'start it with --control-port 0' }], isError: true });
    const missing = await tools.call('get_exchange', { id: 'missing' })!;
    expect(missing.isError).toBe(true);
    expect(missing.content[0]?.text).toMatch(/No exchange/);
    const cursor = await tools.call('search_exchanges', { cursor: 'nope' })!;
    expect(cursor.isError).toBe(true);
  });

  it('rethrows what it does not understand', async () => {
    const api = fakeApi({
      health: async () => {
        throw new TypeError('bug');
      },
    });
    await expect(createMcpTools({ api, redact: true, fingerprint }).call('status', {})!).rejects.toThrow('bug');
  });

  it('validates arguments against the schema', async () => {
    const tools = createMcpTools({ api: fakeApi(), redact: true, fingerprint });
    const result = await tools.call('get_exchange', { id: '', parts: ['everything'], extra: 1 })!;
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toMatch(/Invalid arguments for get_exchange: .*\/id.*\/parts\/0/);
    expect((await tools.call('compare_exchanges', { baseId: 'a' })!).isError).toBe(true);
    expect((await tools.call('search_exchanges', { limit: 101 })!).isError).toBe(true);
  });

  it('get_exchange returns the asked-for parts with credentials redacted', async () => {
    const tools = createMcpTools({ api: fakeApi(), redact: true, fingerprint });
    const data = parse(await tools.call('get_exchange', { id: 'good' })!);
    expect(data.request.headers.authorization).toMatch(/^Bearer \[REDACTED len=3 fp=/);
    expect(data.response.body.text).toBe('{\n  "status": 200\n}');
    expect(data.timing).toEqual({ ttfbMs: 3 });
    const only = parse(await tools.call('get_exchange', { id: 'good', parts: ['timing'], maxBodyChars: 0 })!);
    expect(Object.keys(only)).toEqual(['summary', 'source', 'timing']);
  });

  it('compare_exchanges fetches both and diffs them', async () => {
    const tools = createMcpTools({ api: fakeApi(), redact: true, fingerprint });
    const data = parse(
      await tools.call('compare_exchanges', { baseId: 'good', targetId: 'bad', ignoreHeaders: ['x-a'] })!,
    );
    expect(data.response.status).toEqual([200, 500]);
    expect(data.response.body.json.entries).toEqual([{ path: '$.status', op: 'replace', before: 200, after: 500 }]);
    expect(data.ignoredHeaders).toContain('x-a');
  });

  it('search_exchanges passes through to the search', async () => {
    const tools = createMcpTools({ api: fakeApi(), redact: true });
    const data = parse(await tools.call('search_exchanges', { query: 'status:5xx', source: 'live' })!);
    expect(data).toEqual({ items: [], source: 'live', oldestAvailable: 1000 });
  });
});
