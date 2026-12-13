import type { Command } from 'commander';
import { findLiveRunState } from '../infra/fs/runStateStore';
import { stopInstance } from '../infra/process/stopInstance';
import { formatRunStatus } from '../presentation/runStatus';
import { parsePort } from './optionParsers';

/** Shared by `detour status`/`detour stop` (issue #20) when nothing is tracked as running on `port`. */
export function reportNotRunning(port: number): void {
  console.log(`detour is not running on port ${port}.`);
  process.exitCode = 1;
}

/** Wires `detour status`/`detour stop` into the CLI (issue #20's run-state tracking). */
export function registerProcessCommands(program: Command): void {
  program
    .command('status')
    .description('Shows whether a detour instance (--detach or foreground) is running on the given --port (issue #20)')
    .option('-p, --port <port>', 'Port to check (matches the --port a `detour start` was given)', '8080')
    .action((options: { port: string }) => {
      try {
        const port = parsePort(options.port, '--port');
        const state = findLiveRunState(port);
        if (!state) {
          reportNotRunning(port);
          return;
        }
        for (const line of formatRunStatus(port, state)) console.log(line);
      } catch (err) {
        console.error(`✖ ${err instanceof Error ? err.message : String(err)}`);
        process.exitCode = 1;
      }
    });

  program
    .command('stop')
    .description('Stops a detour instance (--detach or foreground) running on the given --port (issue #20)')
    .option('-p, --port <port>', 'Port of the instance to stop (matches the --port it was given)', '8080')
    .action(async (options: { port: string }) => {
      try {
        const port = parsePort(options.port, '--port');
        const state = findLiveRunState(port);
        if (!state) {
          reportNotRunning(port);
          return;
        }
        await stopInstance(state);
        console.log(`✔ Stopped detour (pid ${state.pid}) on port ${port}.`);
      } catch (err) {
        console.error(`✖ ${err instanceof Error ? err.message : String(err)}`);
        process.exitCode = 1;
      }
    });
}
