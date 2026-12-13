import { describe, expect, it } from 'vitest';
import type { RunState } from '../domain/daemon/types';
import { formatRunStatus } from './runStatus';

function state(overrides: Partial<RunState> = {}): RunState {
  return {
    pid: 4242,
    requestedPort: 8080,
    proxyPort: 8080,
    dashboardPort: 4040,
    headless: false,
    detached: true,
    startedAt: Date.UTC(2026, 11, 13, 4, 0, 0),
    ...overrides,
  };
}

describe('formatRunStatus', () => {
  it('lists the proxy, dashboard and start time of a running instance', () => {
    expect(formatRunStatus(8080, state())).toEqual([
      '✔ detour is running on port 8080 (pid 4242, detached)',
      '  Proxy     → http://localhost:8080',
      '  Dashboard → http://localhost:4040',
      '  Started   → 2026-12-13T04:00:00.000Z',
    ]);
  });

  it('shows the control API port when the instance was started with --control-port', () => {
    const lines = formatRunStatus(8080, state({ controlPort: 4141 }));
    expect(lines).toContain('  Control   → http://127.0.0.1:4141 (loopback only)');
    // Between the dashboard and the start time, so the ports read together.
    expect(lines.indexOf('  Control   → http://127.0.0.1:4141 (loopback only)')).toBe(3);
  });

  it('prints no control line when the state file has no controlPort (not enabled, or written by an older version)', () => {
    expect(formatRunStatus(8080, state()).some((line) => line.includes('Control'))).toBe(false);
  });

  it('says the dashboard is disabled for a --headless foreground run, and shows its log file when there is one', () => {
    const lines = formatRunStatus(
      8080,
      state({ dashboardPort: undefined, headless: true, detached: false, logFile: '/home/me/.detour/logs/8080.log' }),
    );
    expect(lines[0]).toBe('✔ detour is running on port 8080 (pid 4242, foreground)');
    expect(lines).toContain('  Dashboard → disabled (--headless)');
    expect(lines.at(-1)).toBe('  Logs      → /home/me/.detour/logs/8080.log');
  });
});
