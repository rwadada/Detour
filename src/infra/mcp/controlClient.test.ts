import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { RunState } from '../../domain/daemon/types';
import { ControlApiError, ControlUnavailableError } from '../../usecase/mcp/controlApi';
import { createControlClient, searchPath } from './controlClient';

const TOKEN = 't'.repeat(64);
const servers: http.Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
});

interface Seen {
  url?: string;
  headers?: http.IncomingHttpHeaders;
}

async function control(handler: (req: http.IncomingMessage, res: http.ServerResponse) => void, seen: Seen = {}) {
  const server = http.createServer((req, res) => {
    seen.url = req.url;
    seen.headers = req.headers;
    handler(req, res);
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return (server.address() as AddressInfo).port;
}

const state = (controlPort?: number): RunState => ({
  pid: 77,
  requestedPort: 8080,
  proxyPort: 8080,
  dashboardPort: 8081,
  ...(controlPort !== undefined ? { controlPort } : {}),
  headless: false,
  detached: false,
  startedAt: 0,
});

const json = (status: number, body: unknown) => (_req: http.IncomingMessage, res: http.ServerResponse) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

describe('createControlClient', () => {
  it('reads /health with the bearer token and a loopback Host, and adds where the instance runs', async () => {
    const seen: Seen = {};
    const port = await control(
      json(200, {
        ok: true,
        version: '2.6.0',
        intercept: { enabled: true },
        focus: { hosts: [] },
        persist: false,
        backlog: { count: 0, capacity: 500, oldestStartedAt: null },
      }),
      seen,
    );
    const client = createControlClient({ proxyPort: 8080, findRunState: () => state(port), readToken: () => TOKEN });
    expect(await client.health()).toEqual({
      version: '2.6.0',
      pid: 77,
      proxyPort: 8080,
      dashboardPort: 8081,
      controlPort: port,
      intercept: { enabled: true },
      focus: { hosts: [] },
      persist: false,
      backlog: { count: 0, capacity: 500, oldestStartedAt: null },
    });
    expect(seen.url).toBe('/health');
    expect(seen.headers?.authorization).toBe(`Bearer ${TOKEN}`);
    expect(seen.headers?.host).toBe(`127.0.0.1:${port}`);
    expect(seen.headers?.origin).toBeUndefined();
  });

  it('builds the search query and encodes an exchange id', async () => {
    const seen: Seen = {};
    const port = await control(json(200, { exchanges: [], hasMore: false }), seen);
    const client = createControlClient({ proxyPort: 8080, findRunState: () => state(port), readToken: () => TOKEN });
    await client.searchExchanges({
      source: 'history',
      limit: 5,
      q: 'a b',
      since: 1,
      until: 2,
      before: { startedAt: 3, id: 'x' },
    });
    expect(seen.url).toBe(
      '/exchanges?fields=summary&order=newest&source=history&limit=5&q=a+b&since=1&until=2&before=3&beforeId=x',
    );
    await client.getExchange('a/b c');
    expect(seen.url).toBe('/exchanges/a%2Fb%20c');
    expect(searchPath({ source: 'live', limit: 1 })).toBe('/exchanges?fields=summary&order=newest&source=live&limit=1');
    expect(searchPath({ source: 'live', limit: 1, redacted: true })).toBe(
      '/exchanges?fields=summary&order=newest&source=live&limit=1&match=redacted',
    );
  });

  it('says what to do when Detour is not running, runs without the control API, or no token is at hand', async () => {
    const notRunning = createControlClient({ proxyPort: 9999, findRunState: () => undefined, readToken: () => TOKEN });
    await expect(notRunning.health()).rejects.toThrow(
      /not running on port 9999.*detour start --port 9999 --control-port 0/,
    );
    const noControl = createControlClient({ proxyPort: 8080, findRunState: () => state(), readToken: () => TOKEN });
    await expect(noControl.health()).rejects.toThrow(/without its control API.*--control-port 0/);
    const noToken = createControlClient({ proxyPort: 8080, findRunState: () => state(1), readToken: () => undefined });
    await expect(noToken.searchExchanges({ source: 'live', limit: 1 })).rejects.toThrow(ControlUnavailableError);
  });

  it('turns HTTP failures into errors the tools can report', async () => {
    const reject = await control(json(401, { error: 'no' }));
    const client401 = createControlClient({
      proxyPort: 8080,
      findRunState: () => state(reject),
      readToken: () => TOKEN,
    });
    await expect(client401.health()).rejects.toThrow(/rejected the access token/);

    const missing = await control(json(404, { error: 'No exchange with id "x"' }));
    const client404 = createControlClient({
      proxyPort: 8080,
      findRunState: () => state(missing),
      readToken: () => TOKEN,
    });
    await expect(client404.getExchange('x')).rejects.toEqual(new ControlApiError(404, 'No exchange with id "x"'));

    const broken = await control((_req, res) => {
      res.writeHead(500);
      res.end('plain text');
    });
    const client500 = createControlClient({
      proxyPort: 8080,
      findRunState: () => state(broken),
      readToken: () => TOKEN,
    });
    await expect(client500.getExchange('x')).rejects.toThrow('The control API answered HTTP 500');

    const notJson = await control((_req, res) => {
      res.writeHead(200);
      res.end('<html>');
    });
    const clientHtml = createControlClient({
      proxyPort: 8080,
      findRunState: () => state(notJson),
      readToken: () => TOKEN,
    });
    await expect(clientHtml.getExchange('x')).rejects.toThrow(/not JSON/);
  });

  it('reports a control port nothing listens on as unreachable', async () => {
    const port = await control(json(200, {}));
    await new Promise((r) => servers.pop()!.close(r));
    const client = createControlClient({ proxyPort: 8080, findRunState: () => state(port), readToken: () => TOKEN });
    await expect(client.health()).rejects.toThrow(/Could not reach Detour's control API/);
  });
});
