import http from 'node:http';
import type { RunState } from '../../domain/daemon/types';
import {
  ControlApiError,
  ControlUnavailableError,
  type ControlApi,
  type ExchangeSearch,
  type FetchedExchange,
  type SessionHealth,
  type SummaryPage,
} from '../../usecase/mcp/controlApi';

/**
 * `ControlApi` over loopback HTTP: finds the `detour start` running on
 * `proxyPort` through its run-state file (afresh on every call, so starting
 * or restarting Detour after `detour mcp` needs nothing else), and calls its
 * control API with the dashboard access token. Only ever `GET`.
 */

export const CONTROL_REQUEST_TIMEOUT_MS = 10_000;
/** A full exchange is at most two 256 KB bodies, base64 — this leaves room and still bounds a misbehaving peer. */
export const MAX_CONTROL_RESPONSE_BYTES = 16 * 1024 * 1024;

export interface ControlClientOptions {
  /** The `--port` the `detour start` to read was started with. */
  proxyPort: number;
  findRunState: (proxyPort: number) => RunState | undefined;
  readToken: () => string | undefined;
}

function startHint(proxyPort: number): string {
  return `detour start --port ${proxyPort} --control-port 0`;
}

interface Target {
  state: RunState;
  controlPort: number;
  token: string;
}

function resolveTarget(options: ControlClientOptions): Target {
  const { proxyPort } = options;
  const state = options.findRunState(proxyPort);
  if (!state) {
    throw new ControlUnavailableError(
      `Detour is not running on port ${proxyPort}. Ask the user to start it with \`${startHint(proxyPort)}\` ` +
        '(add --persist to keep history beyond the newest exchanges), then try again.',
    );
  }
  if (state.controlPort === undefined) {
    throw new ControlUnavailableError(
      `Detour is running on port ${proxyPort} but without its control API, which these tools read. ` +
        `Ask the user to restart it with \`--control-port 0\` added (for example \`${startHint(proxyPort)}\`).`,
    );
  }
  const token = options.readToken();
  if (token === undefined) {
    throw new ControlUnavailableError(
      'No Detour access token is available to detour mcp. Run it as the same OS user as `detour start`, ' +
        'or pass the same DETOUR_DASHBOARD_TOKEN to both.',
    );
  }
  return { state, controlPort: state.controlPort, token };
}

function errorMessage(body: string): string | undefined {
  try {
    const parsed = JSON.parse(body) as { error?: unknown };
    return typeof parsed.error === 'string' ? parsed.error : undefined;
  } catch {
    return undefined;
  }
}

/** The body of a 2xx answer, parsed; anything else becomes the error the tools report. */
function parseResponse(status: number, body: string): unknown {
  if (status === 401) {
    throw new ControlUnavailableError(
      'The running Detour rejected the access token detour mcp has. Run detour mcp as the same OS user as ' +
        '`detour start`, and with the same DETOUR_DASHBOARD_TOKEN if one is set.',
    );
  }
  if (status < 200 || status >= 300) {
    throw new ControlApiError(status, errorMessage(body) ?? `The control API answered HTTP ${status}`);
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new ControlApiError(502, 'The control API answered with something that is not JSON');
  }
}

function getJson(target: Target, path: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: target.controlPort,
        path,
        method: 'GET',
        headers: {
          Host: `127.0.0.1:${target.controlPort}`,
          Authorization: `Bearer ${target.token}`,
          Accept: 'application/json',
        },
        timeout: CONTROL_REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_CONTROL_RESPONSE_BYTES) {
            req.destroy(new ControlApiError(502, 'The control API response was too large'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('end', () => {
          try {
            resolve(parseResponse(res.statusCode ?? 0, Buffer.concat(chunks).toString('utf8')));
          } catch (err) {
            reject(err as Error);
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new ControlApiError(504, 'The control API did not answer in time')));
    req.on('error', (err) => {
      if (err instanceof ControlApiError) reject(err);
      else
        reject(
          new ControlUnavailableError(
            `Could not reach Detour's control API on 127.0.0.1:${target.controlPort} (${err.message}).`,
          ),
        );
    });
    req.end();
  });
}

interface HealthBody {
  version: string | null;
  intercept: SessionHealth['intercept'];
  focus: SessionHealth['focus'];
  persist: boolean;
  backlog: SessionHealth['backlog'];
}

export function searchPath(params: ExchangeSearch): string {
  const query = new URLSearchParams({
    fields: 'summary',
    order: 'newest',
    source: params.source,
    limit: String(params.limit),
  });
  if (params.q !== undefined) query.set('q', params.q);
  if (params.since !== undefined) query.set('since', String(params.since));
  if (params.until !== undefined) query.set('until', String(params.until));
  if (params.redacted) query.set('match', 'redacted');
  if (params.before) {
    query.set('before', String(params.before.startedAt));
    query.set('beforeId', params.before.id);
  }
  return `/exchanges?${query.toString()}`;
}

export function createControlClient(options: ControlClientOptions): ControlApi {
  return {
    async health() {
      const target = resolveTarget(options);
      const body = (await getJson(target, '/health')) as HealthBody;
      return {
        version: body.version,
        pid: target.state.pid,
        proxyPort: target.state.proxyPort,
        ...(target.state.dashboardPort !== undefined ? { dashboardPort: target.state.dashboardPort } : {}),
        controlPort: target.controlPort,
        intercept: body.intercept,
        focus: body.focus,
        persist: body.persist,
        backlog: body.backlog,
      };
    },
    async searchExchanges(params) {
      return (await getJson(resolveTarget(options), searchPath(params))) as SummaryPage;
    },
    async getExchange(id) {
      return (await getJson(resolveTarget(options), `/exchanges/${encodeURIComponent(id)}`)) as FetchedExchange;
    },
  };
}
