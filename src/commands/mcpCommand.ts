import type { Command } from 'commander';
import { readDashboardToken } from '../infra/fs/dashboardAccessStore';
import { findLiveRunState } from '../infra/fs/runStateStore';
import { createControlClient } from '../infra/mcp/controlClient';
import { runStdioServer } from '../infra/mcp/stdioServer';
import { createMcpServer } from '../usecase/mcp/mcpServer';
import { createMcpTools } from '../usecase/mcp/tools';
import { parsePort } from './optionParsers';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- reads package.json at runtime, as cli.ts does.
const pkg = require('../../package.json') as { version: string };

/**
 * `detour mcp`: a Model Context Protocol server on stdio that lets a coding
 * agent read what a running `detour start --control-port …` captured. Read
 * only (stage 1 of the MCP design); credentials are redacted unless the
 * person starting it passes `--no-redact` — an agent can't turn that off.
 */
export function registerMcpCommand(program: Command): void {
  program
    .command('mcp')
    .description(
      'Runs an MCP server on stdio for coding agents (Claude Code, Cursor, …) to read the traffic a running ' +
        '`detour start --control-port 0` captured. Read only.',
    )
    .option('-p, --port <port>', 'The --port of the `detour start` to read', '8080')
    .option('--no-redact', 'Show credentials (Authorization, cookies, tokens) as captured instead of redacting them')
    .action(async (options: { port: string; redact: boolean }) => {
      let port: number;
      try {
        port = parsePort(options.port, '--port');
        if (port === 0) throw new Error('--port must name the port `detour start` was given (not 0)');
      } catch (err) {
        console.error(`✖ ${err instanceof Error ? err.message : String(err)}`);
        process.exitCode = 1;
        return;
      }
      const log = (message: string) => process.stderr.write(`${message}\n`);
      const api = createControlClient({
        proxyPort: port,
        findRunState: findLiveRunState,
        readToken: readDashboardToken,
      });
      const tools = createMcpTools({ api, redact: options.redact });
      const server = createMcpServer({ tools, version: pkg.version, log });
      log(`detour mcp: reading the detour on port ${port}${options.redact ? '' : ' (redaction OFF)'}`);
      await runStdioServer({ server, input: process.stdin, output: process.stdout, log });
    });
}
