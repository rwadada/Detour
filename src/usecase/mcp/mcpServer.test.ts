import { describe, expect, it } from 'vitest';
import { createMcpServer, LATEST_PROTOCOL_VERSION, SERVER_INSTRUCTIONS } from './mcpServer';
import type { McpTools } from './tools';

function server(call: McpTools['call'] = () => undefined, log?: (m: string) => void) {
  const tools: McpTools = { definitions: [], call };
  return createMcpServer({ tools, version: '9.9.9', ...(log ? { log } : {}) });
}

async function send(s: ReturnType<typeof server>, message: unknown): Promise<unknown> {
  const line = await s.handleLine(typeof message === 'string' ? message : JSON.stringify(message));
  return line === undefined ? undefined : JSON.parse(line);
}

describe('createMcpServer', () => {
  it('initializes with the client’s protocol version when supported, the latest otherwise', async () => {
    const s = server();
    const answer = (await send(s, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26' },
    })) as { result: Record<string, unknown> };
    expect(answer.result).toEqual({
      protocolVersion: '2025-03-26',
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'detour', title: 'Detour', version: '9.9.9' },
      instructions: SERVER_INSTRUCTIONS,
    });
    expect(SERVER_INSTRUCTIONS).toMatch(/untrusted data/);
    const other = (await send(s, {
      jsonrpc: '2.0',
      id: 'a',
      method: 'initialize',
      params: { protocolVersion: '1999' },
    })) as {
      result: { protocolVersion: string };
    };
    expect(other.result.protocolVersion).toBe(LATEST_PROTOCOL_VERSION);
  });

  it('answers ping and tools/list, and ignores notifications and responses', async () => {
    const s = server();
    expect(await send(s, { jsonrpc: '2.0', id: 2, method: 'ping' })).toEqual({ jsonrpc: '2.0', id: 2, result: {} });
    expect(await send(s, { jsonrpc: '2.0', id: 3, method: 'tools/list' })).toEqual({
      jsonrpc: '2.0',
      id: 3,
      result: { tools: [] },
    });
    expect(await send(s, { jsonrpc: '2.0', method: 'notifications/initialized' })).toBeUndefined();
    expect(await send(s, { jsonrpc: '2.0', id: 9, result: {} })).toBeUndefined();
    expect(await s.handleLine('   ')).toBeUndefined();
  });

  it('calls a tool and returns its result', async () => {
    const seen: unknown[] = [];
    const s = server((name, args) => {
      seen.push([name, args]);
      return name === 'status' ? Promise.resolve({ content: [{ type: 'text', text: 'ok' }] }) : undefined;
    });
    expect(
      await send(s, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'status', arguments: { a: 1 } } }),
    ).toEqual({
      jsonrpc: '2.0',
      id: 4,
      result: { content: [{ type: 'text', text: 'ok' }] },
    });
    expect(seen).toEqual([['status', { a: 1 }]]);
  });

  it('answers bad requests with JSON-RPC errors', async () => {
    const s = server();
    const code = async (message: unknown) => ((await send(s, message)) as { error: { code: number } }).error.code;
    expect(await code('{oops')).toBe(-32700);
    expect(await code([{ jsonrpc: '2.0', id: 1, method: 'ping' }])).toBe(-32600);
    expect(await code({ id: 1, method: 'ping' })).toBe(-32600);
    expect(await code(42)).toBe(-32600);
    expect(await code({ jsonrpc: '2.0', id: { x: 1 }, method: 'ping' })).toBe(-32600);
    expect(await code({ jsonrpc: '2.0', id: 1, method: 'ping', params: [1] })).toBe(-32602);
    expect(await code({ jsonrpc: '2.0', id: 1, method: 'resources/list' })).toBe(-32601);
    expect(await code({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 3 } })).toBe(-32602);
    expect(await code({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'x', arguments: [1] } })).toBe(
      -32602,
    );
    expect(await code({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'replay' } })).toBe(-32602);
  });

  it('logs an unexpected failure and answers with an internal error without its details', async () => {
    const logged: string[] = [];
    const s = server(
      () => Promise.reject(new Error('kaboom')),
      (m) => logged.push(m),
    );
    const answer = (await send(s, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'status' } })) as {
      error: { code: number; message: string };
    };
    expect(answer.error.code).toBe(-32603);
    expect(answer.error.message).not.toContain('kaboom');
    expect(logged.join('\n')).toContain('kaboom');
    const silent = server(() => Promise.reject('plain'));
    expect(
      (
        (await send(silent, { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 's' } })) as {
          error: { code: number };
        }
      ).error.code,
    ).toBe(-32603);
  });
});
