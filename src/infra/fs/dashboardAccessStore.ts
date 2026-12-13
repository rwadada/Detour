import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  generateDashboardToken,
  isValidDashboardToken,
  MIN_DASHBOARD_TOKEN_LENGTH,
} from '../../domain/auth/dashboardAccess';
import { ensureOwnerOnlyDir, publishOwnerOnlyFile, writeOwnerOnlyFile } from './ownerOnly';

/** `~/.detour/dashboard-token` — the persisted dashboard access token (issue #205). */
export function resolveDashboardTokenPath(): string {
  return path.join(os.homedir(), '.detour', 'dashboard-token');
}

/**
 * Returns the dashboard's access token, creating and persisting one the first
 * time.
 *
 * Persisted rather than regenerated on every start for two reasons: a
 * `detour update` (or any restart) would otherwise lock a still-open
 * dashboard tab out until its owner copied a new URL, and cookies are scoped
 * to a host, not a port — two Detour instances on different ports share one
 * cookie jar entry, so they have to agree on the secret behind it.
 *
 * The file sits next to the CA private key and holds an equivalent kind of
 * local secret, so it gets the same treatment: `~/.detour` owner-only, the
 * file 0600.
 */
export function loadOrCreateDashboardToken(tokenPath: string = resolveDashboardTokenPath()): string {
  const existing = readValidToken(tokenPath);
  if (existing) {
    // A file left readable by something else is not secret any more.
    if (process.platform !== 'win32') fs.chmodSync(tokenPath, 0o600);
    return existing;
  }
  ensureOwnerOnlyDir(path.dirname(tokenPath));
  const token = generateDashboardToken();
  // Create-if-absent: two instances starting at once on a fresh machine must end up sharing one token (cookies are
  // per host, not per port), so the one that loses the race adopts the winner's.
  if (publishOwnerOnlyFile(tokenPath, `${token}\n`)) return token;
  const winner = readValidToken(tokenPath);
  if (winner) return winner;
  // An invalid or empty leftover: replace it.
  writeOwnerOnlyFile(tokenPath, `${token}\n`);
  return token;
}

function readValidToken(tokenPath: string): string | undefined {
  try {
    const value = fs.readFileSync(tokenPath, 'utf8').trim();
    return isValidDashboardToken(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The token `detour start` uses: `DETOUR_DASHBOARD_TOKEN` when set (for
 * scripts and tests that need a known value), otherwise the persisted one.
 * A set-but-unusable value is an error rather than being silently ignored —
 * falling back would leave the caller holding a token the dashboard does not
 * actually accept.
 */
export function resolveDashboardToken(env: NodeJS.ProcessEnv = process.env, tokenPath?: string): string {
  const fromEnv = env.DETOUR_DASHBOARD_TOKEN;
  if (fromEnv !== undefined && fromEnv !== '') {
    if (!isValidDashboardToken(fromEnv)) {
      throw new Error(
        `DETOUR_DASHBOARD_TOKEN must be at least ${MIN_DASHBOARD_TOKEN_LENGTH} characters from A-Z a-z 0-9 . _ ~ -`,
      );
    }
    return fromEnv;
  }
  return loadOrCreateDashboardToken(tokenPath);
}

/**
 * The token a running `detour start` accepts, for a client on this machine
 * (`detour mcp`): `DETOUR_DASHBOARD_TOKEN` when set, otherwise the persisted
 * one. Unlike `resolveDashboardToken` it never creates a token or touches the
 * file's permissions — a client has no business minting the secret — and it
 * answers `undefined` when neither holds a usable token.
 */
export function readDashboardToken(env: NodeJS.ProcessEnv = process.env, tokenPath?: string): string | undefined {
  const fromEnv = env.DETOUR_DASHBOARD_TOKEN;
  if (fromEnv !== undefined && fromEnv !== '') return isValidDashboardToken(fromEnv) ? fromEnv : undefined;
  return readValidToken(tokenPath ?? resolveDashboardTokenPath());
}
