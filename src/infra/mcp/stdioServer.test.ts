import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import type { McpServer } from '../../usecase/mcp/mcpServer';
import { MAX_LINE_BYTES, runStdioServer } from './stdioServer';

function harness(server: McpServer) {
  const input = new PassThrough();
  const output = new PassThrough();
  const logs: string[] = [];
  let written = '';
  output.on('data', (chunk: Buffer) => {
    written += chunk.toString('utf8');
  });
  const done = runStdioServer({ server, input, output, log: (m) => logs.push(m) });
  return { input, done, logs, lines: () => written.split('\n').filter((l) => l !== '') };
}

const echo: McpServer = { handleLine: async (line) => (line === 'quiet' ? undefined : `echo:${line}`) };

describe('runStdioServer', () => {
  it('answers each line, across chunk boundaries and CRLF, and finishes when stdin ends', async () => {
    const h = harness(echo);
    h.input.write('one\r\ntw');
    h.input.write('o\nquiet\n');
    h.input.end('three');
    await h.done;
    expect(h.lines()).toEqual(['echo:one', 'echo:two', 'echo:three']);
  });

  it('answers requests as they complete rather than in order', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const server: McpServer = {
      handleLine: async (line) => {
        if (line === 'slow') await gate;
        return line;
      },
    };
    const h = harness(server);
    h.input.write('slow\nfast\n');
    await new Promise((r) => setTimeout(r, 10));
    expect(h.lines()).toEqual(['fast']);
    release();
    h.input.end();
    await h.done;
    expect(h.lines()).toEqual(['fast', 'slow']);
  });

  it('drops an overlong line with one parse error and carries on', async () => {
    const h = harness(echo);
    h.input.write('x'.repeat(MAX_LINE_BYTES + 1));
    h.input.write('more of the same');
    h.input.write(' line\nnext\n');
    h.input.end();
    await h.done;
    const lines = h.lines();
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]!)).toMatchObject({ id: null, error: { code: -32700 } });
    expect(lines[1]).toBe('echo:next');
  });

  it('logs a failure from the server instead of writing it to stdout', async () => {
    const h = harness({ handleLine: () => Promise.reject(new Error('nope')) });
    h.input.end('a\n');
    await h.done;
    expect(h.lines()).toEqual([]);
    expect(h.logs).toEqual(['detour mcp: nope']);
  });

  it('stops, without crashing, when the client has gone away and stdout fails', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const logs: string[] = [];
    const done = runStdioServer({ server: echo, input, output, log: (m) => logs.push(m) });
    output.destroy(new Error('EPIPE'));
    await done;
    expect(logs).toEqual(['detour mcp: stdout error: EPIPE']);
  });

  it('stops on a stdin error', async () => {
    const h = harness(echo);
    h.input.destroy(new Error('EPIPE'));
    await h.done;
    expect(h.logs).toEqual(['detour mcp: stdin error: EPIPE']);
  });
});
