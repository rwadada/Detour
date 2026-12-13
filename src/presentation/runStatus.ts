import type { RunState } from '../domain/daemon/types';

/**
 * The lines `detour status` prints for an instance found running on `port`
 * (issue #20). Pure so the wording can be unit-tested without a live daemon;
 * `commands/processCommands.ts` prints them.
 *
 * The control API line (issue #212) appears only when the state file records
 * a `controlPort` — i.e. the instance was started with `--control-port`. A
 * state file written by an older version has no such field, so its absence
 * is not printed as "off".
 */
export function formatRunStatus(port: number, state: RunState): string[] {
  const lines = [
    `✔ detour is running on port ${port} (pid ${state.pid}${state.detached ? ', detached' : ', foreground'})`,
    `  Proxy     → http://localhost:${state.proxyPort}`,
    state.dashboardPort !== undefined
      ? `  Dashboard → http://localhost:${state.dashboardPort}`
      : '  Dashboard → disabled (--headless)',
  ];
  if (state.controlPort !== undefined) {
    lines.push(`  Control   → http://127.0.0.1:${state.controlPort} (loopback only)`);
  }
  lines.push(`  Started   → ${new Date(state.startedAt).toISOString()}`);
  if (state.logFile) lines.push(`  Logs      → ${state.logFile}`);
  return lines;
}
