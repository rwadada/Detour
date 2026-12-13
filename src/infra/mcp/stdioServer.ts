import type { Readable, Writable } from 'node:stream';
import type { McpServer } from '../../usecase/mcp/mcpServer';

/**
 * MCP's stdio transport: one JSON-RPC message per line on stdin, one per
 * line on stdout, nothing else on stdout (logs go to stderr). Requests are
 * answered as they complete, so a slow `tools/call` doesn't hold up a
 * `ping`. Resolves once stdin ends and every pending answer is written.
 */

/** A longer line is dropped unread (answered with a parse error) rather than buffered without limit. */
export const MAX_LINE_BYTES = 4 * 1024 * 1024;

export interface StdioOptions {
  server: McpServer;
  input: Readable;
  output: Writable;
  log: (message: string) => void;
}

const PARSE_ERROR_LINE = JSON.stringify({
  jsonrpc: '2.0',
  id: null,
  error: { code: -32700, message: `Parse error: message longer than ${MAX_LINE_BYTES} bytes` },
});

export function runStdioServer(options: StdioOptions): Promise<void> {
  const { server, input, output, log } = options;
  const pending = new Set<Promise<void>>();
  let buffer = '';
  let discarding = false;

  const write = (line: string) => {
    output.write(`${line}\n`);
  };

  const dispatch = (line: string) => {
    const task = server
      .handleLine(line)
      .then((answer) => {
        if (answer !== undefined) write(answer);
      })
      .catch((err: unknown) => log(`detour mcp: ${err instanceof Error ? err.message : String(err)}`))
      .finally(() => pending.delete(task));
    pending.add(task);
  };

  const onData = (chunk: Buffer | string) => {
    buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    let newline = buffer.indexOf('\n');
    while (newline !== -1) {
      const line = buffer.slice(0, newline).replace(/\r$/, '');
      buffer = buffer.slice(newline + 1);
      if (discarding) discarding = false;
      else dispatch(line);
      newline = buffer.indexOf('\n');
    }
    if (Buffer.byteLength(buffer, 'utf8') > MAX_LINE_BYTES) {
      if (!discarding) write(PARSE_ERROR_LINE);
      discarding = true;
      buffer = '';
    }
  };

  return new Promise((resolve) => {
    // The client went away mid-answer (EPIPE): nobody is left to answer, so stop rather than crash on the next write.
    output.on('error', (err) => {
      log(`detour mcp: stdout error: ${err.message}`);
      input.destroy();
      resolve();
    });
    input.setEncoding?.('utf8');
    input.on('data', onData);
    input.on('end', () => {
      if (!discarding && buffer.trim() !== '') dispatch(buffer);
      buffer = '';
      void Promise.allSettled([...pending]).then(() => resolve());
    });
    input.on('error', (err) => {
      log(`detour mcp: stdin error: ${err.message}`);
      void Promise.allSettled([...pending]).then(() => resolve());
    });
  });
}
