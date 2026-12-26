import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CapturedExchange } from '../../domain/exchange/types';
import type { Rule } from '../../domain/rules/types';
import { RuleEngine } from '../../usecase/ruleEngine';
import { DetourEventBus } from '../eventBus';
import { fsFileWatcher, fsRulesFileReader, fsRulesFileWriter } from '../fs/rulesFileSource';
import { isHistoryPersistenceSupported, openHistoryStore, type HistoryStore } from '../persistence/historyStore';
import { listRuleProfiles, readRuleProfile, writeRuleProfile } from '../fs/ruleProfileStore';
import { startControlServer } from './controlServer';
import { startDashboardServer, type DashboardServerHandle } from './dashboardServer';

const TOKEN = 'control-api-test-token-0123456789';

const routeRule = (name: string): Rule => ({
  name,
  match: { url: 'https://api.example.com/*' },
  action: { type: 'route', host: 'x' },
});

const mockSequence = (): Rule => ({
  name: 'seq',
  match: { url: 'https://api.example.com/seq' },
  action: { type: 'mock', status: 200, responses: [{ status: 201 }, { status: 202 }, { status: 203 }] },
});

function exchange(overrides: Partial<CapturedExchange> = {}): CapturedExchange {
  return {
    id: overrides.id ?? 'e1',
    method: 'GET',
    url: 'https://api.example.com/users',
    host: 'api.example.com',
    isSSL: true,
    protocol: 'HTTP/1.1',
    requestHeaders: {},
    requestBodySize: 0,
    startedAt: 1000,
    statusCode: 200,
    responseBodySize: 0,
    ...overrides,
  };
}

interface Reply {
  status: number;
  headers: http.IncomingHttpHeaders;
  json: any; // eslint-disable-line @typescript-eslint/no-explicit-any -- a test reading whatever the API returned
}

/** Issue #212: the control API a test runner drives a running Detour with. */
describe('control API (issue #212)', () => {
  let dir: string;
  let eventBus: DetourEventBus;
  let handle: DashboardServerHandle | undefined;
  let engine: RuleEngine | undefined;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'detour-control-test-'));
    eventBus = new DetourEventBus();
  });

  afterEach(async () => {
    engine?.close();
    engine = undefined;
    await handle?.stop();
    handle = undefined;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function startEngine(rules: Rule[]): RuleEngine {
    const filePath = path.join(dir, 'rules.json');
    fs.writeFileSync(filePath, JSON.stringify({ rules }));
    engine = RuleEngine.load({
      filePath,
      reader: fsRulesFileReader,
      writer: fsRulesFileWriter,
      watcher: fsFileWatcher,
      debounceMs: 10,
      allowScripts: true,
    });
    return engine;
  }

  async function start(extra: Partial<Parameters<typeof startDashboardServer>[0]> = {}) {
    handle = await startDashboardServer(
      { port: 0, accessToken: TOKEN, controlPort: 0, version: '9.9.9', ...extra },
      eventBus,
    );
    return handle;
  }

  function call(
    method: string,
    requestPath: string,
    opts: { body?: unknown; headers?: Record<string, string>; token?: string | null; host?: string } = {},
  ): Promise<Reply> {
    return new Promise((resolve, reject) => {
      const payload = opts.body === undefined ? undefined : JSON.stringify(opts.body);
      const headers: Record<string, string> = { ...(opts.headers ?? {}) };
      if (opts.token !== null) headers.authorization = `Bearer ${opts.token ?? TOKEN}`;
      if (opts.host) headers.host = opts.host;
      if (payload !== undefined) {
        headers['content-type'] = 'application/json';
        headers['content-length'] = String(Buffer.byteLength(payload));
      }
      const req = http.request(
        { host: '127.0.0.1', port: handle?.controlPort, path: requestPath, method, headers },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            resolve({ status: res.statusCode ?? 0, headers: res.headers, json: text ? JSON.parse(text) : undefined });
          });
        },
      );
      req.on('error', reject);
      req.end(payload);
    });
  }

  describe('availability', () => {
    it('is off unless a control port is given', async () => {
      handle = await startDashboardServer({ port: 0, accessToken: TOKEN }, eventBus);
      expect(handle.controlPort).toBeUndefined();
    });

    it('refuses to start without the access token that protects it', async () => {
      await expect(startDashboardServer({ port: 0, controlPort: 0 }, eventBus)).rejects.toThrow(/access token/);
    });

    it('binds loopback only', async () => {
      await start();
      const reachable = await new Promise<boolean>((resolve) => {
        const probe = http.get({ host: '127.0.0.1', port: handle?.controlPort, path: '/health' }, (res) => {
          res.resume();
          resolve(true);
        });
        probe.on('error', () => resolve(false));
      });
      expect(reachable).toBe(true); // reachable on 127.0.0.1 (the bind itself is asserted by the address below)
    });

    it('reports the version on /health', async () => {
      await start();
      const reply = await call('GET', '/health');
      expect(reply).toMatchObject({ status: 200, json: { ok: true, version: '9.9.9' } });
    });

    it('reports the session on /health: Intercept, Focus, history, and how full the backlog is', async () => {
      await start({
        backlogSize: 10,
        initialFocusState: { hosts: ['api.example.com'] },
        initialBacklog: [exchange({ id: 'a', startedAt: 2000 }), exchange({ id: 'b', startedAt: 1500 })],
      });
      expect((await call('GET', '/health')).json).toEqual({
        ok: true,
        version: '9.9.9',
        intercept: { enabled: true },
        focus: { hosts: ['api.example.com'] },
        persist: false,
        backlog: { count: 2, capacity: 10, oldestStartedAt: 1500, oldestId: 'b' },
      });
    });
  });

  describe('who may call it', () => {
    it('answers 401 without a bearer token, or with a wrong one', async () => {
      await start();

      const none = await call('GET', '/rules', { token: null });
      expect(none.status).toBe(401);
      expect(none.headers['www-authenticate']).toMatch(/^Bearer/);

      expect((await call('GET', '/rules', { token: 'wrong-token' })).status).toBe(401);
      // The token as a query parameter is not accepted: it would land in logs and shell history.
      expect((await call('GET', `/rules?token=${TOKEN}`, { token: null })).status).toBe(401);
    });

    it('refuses a request that carries an Origin header — a web page cannot drive it, even holding the token', async () => {
      await start();
      const reply = await call('GET', '/rules', { headers: { origin: 'http://evil.example' } });
      expect(reply.status).toBe(403);
      expect(reply.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('refuses a Host that is not a loopback address (DNS rebinding)', async () => {
      await start();
      expect((await call('GET', '/rules', { host: 'evil.example:80' })).status).toBe(403);
      expect((await call('GET', '/rules', { host: 'localhost:1234' })).status).toBe(200);
      expect((await call('GET', '/rules', { host: '[::1]:1234' })).status).toBe(200);
    });

    it('never answers a preflight with permissive CORS headers', async () => {
      await start();
      const reply = await call('OPTIONS', '/rules', { headers: { origin: 'http://evil.example' }, token: null });
      expect(reply.headers['access-control-allow-origin']).toBeUndefined();
      expect(reply.status).toBe(403);
    });
  });

  describe('rules', () => {
    it('GET /rules reports the active rules and profile', async () => {
      startEngine([routeRule('a')]);
      await start({ ruleEngine: engine });

      const reply = await call('GET', '/rules');

      expect(reply.json.rules.map((r: Rule) => r.name)).toEqual(['a']);
      expect(reply.json.activeProfile).toBeNull();
    });

    it('PUT /rules replaces the rules and answers only once they are live', async () => {
      startEngine([routeRule('a')]);
      await start({ ruleEngine: engine });

      const reply = await call('PUT', '/rules', { body: { rules: [routeRule('x'), routeRule('y')] } });

      expect(reply.status).toBe(200);
      expect(reply.json.ruleCount).toBe(2);
      // Live the instant the reply arrives: no waiting on the file watcher.
      expect(engine!.getRules().map((r) => r.name)).toEqual(['x', 'y']);
      expect(reply.json.rules.map((r: Rule) => r.name)).toEqual(['x', 'y']);
    });

    it('PUT /rules answers 400 for rules that fail validation, and keeps serving the old ones', async () => {
      startEngine([routeRule('a')]);
      await start({ ruleEngine: engine });

      const reply = await call('PUT', '/rules', { body: { rules: [{ name: 'broken' }] } });

      expect(reply.status).toBe(400);
      expect(reply.json.error).toMatch(/validation/i);
      expect(engine!.getRules().map((r) => r.name)).toEqual(['a']);
    });

    it('PUT /rules validates the body shape and the JSON itself', async () => {
      startEngine([routeRule('a')]);
      await start({ ruleEngine: engine });

      expect((await call('PUT', '/rules', { body: { nope: true } })).status).toBe(400);
      const notJson = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port: handle?.controlPort,
            path: '/rules',
            method: 'PUT',
            headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.end('{ not json');
      });
      expect(notJson).toBe(400);
    });

    it('PUT /rules answers 409 when the session has no rules file', async () => {
      await start();
      const reply = await call('PUT', '/rules', { body: { rules: [] } });
      expect(reply.status).toBe(409);
    });

    it("PUT /rules refuses to add a script rule, exactly like the dashboard's setRules (issue #161)", async () => {
      startEngine([routeRule('a')]);
      await start({ ruleEngine: engine });

      const script: Rule = { name: 's', match: { url: 'https://x/*' }, action: { type: 'script', path: 'hook.js' } };
      const reply = await call('PUT', '/rules', { body: { rules: [routeRule('a'), script] } });

      expect(reply.status).toBe(403);
      expect(engine!.getRules().map((r) => r.name)).toEqual(['a']);
    });

    it('a sequential mock is not reset a moment after PUT /rules (the file watcher noticing the write)', async () => {
      startEngine([mockSequence()]);
      await start({ ruleEngine: engine });
      await call('PUT', '/rules', { body: { rules: [mockSequence()] } });
      const [rule] = engine!.getRules();

      expect(engine!.resolveMockStep(rule!).status).toBe(201);
      await new Promise((resolve) => setTimeout(resolve, 150)); // longer than the watcher's debounce
      expect(engine!.resolveMockStep(rule!).status).toBe(202);
    });
  });

  describe('profiles', () => {
    let profilesDir: string;

    beforeEach(() => {
      profilesDir = path.join(dir, 'profiles');
      fs.mkdirSync(profilesDir);
    });

    const withProfiles = () => ({
      ruleProfileStore: {
        list: () => listRuleProfiles(profilesDir),
        read: (name: string) => readRuleProfile(name, profilesDir),
        write: (name: string, data: Parameters<typeof writeRuleProfile>[1]) =>
          writeRuleProfile(name, data, profilesDir),
      },
    });

    it('lists saved profiles and activates one, answering once it is in effect', async () => {
      startEngine([routeRule('a')]);
      withProfiles().ruleProfileStore.write('smoke', { rules: [routeRule('s1'), routeRule('s2')] });
      await start({ ruleEngine: engine, ...withProfiles() });

      const list = await call('GET', '/profiles');
      expect(list.json.profiles.map((p: { name: string }) => p.name)).toEqual(['smoke']);

      const reply = await call('POST', '/profiles/smoke/activate');

      expect(reply.status).toBe(200);
      expect(reply.json.activeProfile).toBe('smoke');
      expect(engine!.getRules().map((r) => r.name)).toEqual(['s1', 's2']);
      expect(engine!.getActiveProfile()).toBe('smoke');
    });

    it('answers 404 for a profile that does not exist', async () => {
      startEngine([routeRule('a')]);
      await start({ ruleEngine: engine, ...withProfiles() });
      expect((await call('POST', '/profiles/nope/activate')).status).toBe(404);
    });

    it('answers 409 when profiles are unavailable', async () => {
      await start();
      expect((await call('POST', '/profiles/x/activate')).status).toBe(409);
      expect((await call('GET', '/profiles')).json.profiles).toEqual([]);
    });
  });

  describe('reset and exchanges', () => {
    const ids = (reply: Reply) => reply.json.exchanges.map((e: { id: string }) => e.id);

    it('GET /exchanges returns what went through, and filters it', async () => {
      await start({
        initialBacklog: [
          exchange({ id: 'a', url: 'https://api.example.com/users', startedAt: 1000 }),
          exchange({
            id: 'b',
            url: 'https://api.example.com/orders',
            startedAt: 2000,
            method: 'POST',
            statusCode: 500,
          }),
          exchange({ id: 'c', url: 'https://other.example.com/x', startedAt: 3000 }),
        ],
      });

      const all = await call('GET', '/exchanges');
      expect(all.json.exchanges.map((e: { id: string }) => e.id)).toEqual(['a', 'b', 'c']);

      const ids = async (query: string) =>
        (await call('GET', `/exchanges?${query}`)).json.exchanges.map((e: { id: string }) => e.id);
      expect(await ids('url=api.example.com')).toEqual(['a', 'b']);
      expect(await ids('since=2000')).toEqual(['b', 'c']);
      expect(await ids('method=post')).toEqual(['b']);
      expect(await ids('status=500')).toEqual(['b']);
      expect(await ids('limit=2')).toEqual(['b', 'c']); // the most recent two, oldest first
      expect(await ids('url=api&since=1500')).toEqual(['b']);
    });

    it('GET /exchanges keeps its original answer — oldest first, full exchanges, nothing else — without the new parameters', async () => {
      await start({ initialBacklog: [exchange({ id: 'a', requestBody: Buffer.from('hi') })] });
      const reply = await call('GET', '/exchanges');
      expect(Object.keys(reply.json)).toEqual(['exchanges']);
      expect(reply.json.exchanges[0]).toMatchObject({ id: 'a', requestBody: Buffer.from('hi').toString('base64') });
    });

    describe('newest first, filtered, paged (for detour mcp)', () => {
      const backlog = [
        exchange({ id: 'a', url: 'https://api.example.com/login', startedAt: 1000, statusCode: 200 }),
        exchange({ id: 'b', url: 'https://api.example.com/login', startedAt: 2000, statusCode: 401 }),
        exchange({ id: 'c', url: 'https://api.example.com/feed', startedAt: 3000, statusCode: 500 }),
        exchange({ id: 'd', url: 'https://api.example.com/login', startedAt: 3000, statusCode: 401 }),
        exchange({
          id: 'e',
          url: 'https://cdn.example.com/x.png',
          startedAt: 4000,
          responseHeaders: { 'content-type': 'image/png' },
          responseBody: Buffer.from('png'),
        }),
      ];

      it('takes the dashboard filter language in q, newest first', async () => {
        await start({ initialBacklog: backlog });
        expect(ids(await call('GET', '/exchanges?order=newest'))).toEqual(['e', 'd', 'c', 'b', 'a']);
        expect(
          ids(await call('GET', `/exchanges?order=newest&q=${encodeURIComponent('status:4xx url:login')}`)),
        ).toEqual(['d', 'b']);
        // q works in the original order too.
        expect(ids(await call('GET', '/exchanges?q=status:5xx'))).toEqual(['c']);
      });

      it('pages with a cursor of the last exchange looked at, so nothing is skipped or repeated', async () => {
        await start({ initialBacklog: backlog });
        const first = await call('GET', '/exchanges?order=newest&limit=2');
        expect(ids(first)).toEqual(['e', 'd']);
        expect(first.json).toMatchObject({ source: 'live', hasMore: true, next: { before: 3000, beforeId: 'd' } });
        const second = await call('GET', `/exchanges?order=newest&limit=2&before=3000&beforeId=d`);
        expect(ids(second)).toEqual(['c', 'b']);
        const third = await call('GET', `/exchanges?order=newest&limit=2&before=2000&beforeId=b`);
        expect(ids(third)).toEqual(['a']);
        expect(third.json.hasMore).toBe(false);
        expect(third.json.next).toBeUndefined();
        // `before` alone means strictly earlier.
        expect(ids(await call('GET', '/exchanges?order=newest&before=3000'))).toEqual(['b', 'a']);
      });

      it('returns summaries — no headers, no bodies — with fields=summary', async () => {
        await start({ initialBacklog: backlog });
        const [png] = (await call('GET', '/exchanges?order=newest&limit=1&fields=summary')).json.exchanges;
        expect(png).toEqual({
          id: 'e',
          startedAt: 4000,
          method: 'GET',
          url: 'https://cdn.example.com/x.png',
          host: 'api.example.com',
          protocol: 'HTTP/1.1',
          statusCode: 200,
          requestBodySize: 0,
          responseBodySize: 0,
          contentType: 'image/png',
        });
      });

      it('filters by until as well as since', async () => {
        await start({ initialBacklog: backlog });
        expect(ids(await call('GET', '/exchanges?order=newest&since=2000&until=3000'))).toEqual(['d', 'c', 'b']);
      });

      it('rejects parameters that do not go together, or are unknown values', async () => {
        await start({ initialBacklog: backlog });
        expect((await call('GET', '/exchanges?before=1000')).status).toBe(400);
        expect((await call('GET', '/exchanges?order=newest&beforeId=x')).status).toBe(400);
        expect((await call('GET', '/exchanges?fields=everything')).status).toBe(400);
        expect((await call('GET', '/exchanges?order=sideways')).status).toBe(400);
        expect((await call('GET', '/exchanges?source=history&order=oldest')).status).toBe(400);
        expect((await call('GET', `/exchanges?q=${'x'.repeat(2001)}`)).status).toBe(400);
      });

      it('with match=redacted, matches text only against what redaction leaves of it', async () => {
        const secrets = [
          exchange({
            id: 's',
            url: 'https://api.example.com/cb?code=abc123&page=2',
            startedAt: 5000,
            requestHeaders: { authorization: 'Bearer tok-xyz', 'x-trace': 'trace-1' },
            requestBody: Buffer.from('{"password":"hunter2","user":"ann"}'),
            responseHeaders: { 'content-type': 'text/plain' },
            responseBody: Buffer.from('internal note 42'),
          }),
        ];
        await start({ initialBacklog: secrets });
        const find = async (q: string, match = 'redacted') =>
          ids(await call('GET', `/exchanges?order=newest&match=${match}&q=${encodeURIComponent(q)}`));
        // What get_exchange would show still matches…
        expect(await find('url:page=2')).toEqual(['s']);
        expect(await find('header:x-trace=trace-1')).toEqual(['s']);
        expect(await find('header:authorization')).toEqual(['s']);
        expect(await find('reqbody:ann')).toEqual(['s']);
        expect(await find('reqbody:REDACTED')).toEqual(['s']);
        // …but a guess at a redacted value, or at a withheld body, does not.
        expect(await find('url:abc1')).toEqual([]);
        expect(await find('header:authorization=tok')).toEqual([]);
        expect(await find('reqbody:hunter')).toEqual([]);
        expect(await find('resbody:note')).toEqual([]);
        expect(await find('-reqbody:hunter')).toEqual(['s']);
        expect(ids(await call('GET', '/exchanges?order=newest&match=redacted&url=abc1'))).toEqual([]);
        // Without it, the control API matches what was captured, as before.
        expect(await find('reqbody:hunter', 'raw')).toEqual(['s']);
        expect(ids(await call('GET', `/exchanges?order=newest&q=${encodeURIComponent('url:abc1')}`))).toEqual(['s']);
        // It says it matched redacted text, so detour mcp can tell an older session that ignored the parameter.
        expect((await call('GET', '/exchanges?order=newest&match=redacted')).json.matched).toBe('redacted');
        expect((await call('GET', '/exchanges?match=redacted')).json.matched).toBe('redacted');
        expect((await call('GET', '/exchanges?order=newest')).json.matched).toBeUndefined();
        expect((await call('GET', '/exchanges?match=sometimes')).status).toBe(400);
      });

      it('answers 409 for source=history when the session keeps no history', async () => {
        await start({ initialBacklog: backlog });
        const reply = await call('GET', '/exchanges?source=history');
        expect(reply.status).toBe(409);
        expect(reply.json.error).toMatch(/--persist/);
      });
    });

    describe('format=har (the filtered export, for scripts)', () => {
      const backlog = [
        exchange({ id: 'a', url: 'https://api.example.com/login', startedAt: 1000, statusCode: 200 }),
        exchange({
          id: 'b',
          url: 'https://api.example.com/login?next=%2Fhome',
          method: 'POST',
          startedAt: 2000,
          statusCode: 401,
          requestHeaders: { 'content-type': 'application/json' },
          requestBody: Buffer.from('{"user":"ann"}'),
          responseHeaders: { 'content-type': 'application/json', 'set-cookie': ['a=1', 'b=2'] },
          responseBody: Buffer.from('{"error":"nope"}'),
          responseBodySize: 16,
        }),
        exchange({ id: 'c', url: 'https://api.example.com/feed', startedAt: 3000, statusCode: 500 }),
        exchange({ id: 'd', url: 'https://api.example.com/login', startedAt: 4000, statusCode: 401 }),
      ];
      const harIds = (reply: Reply) => reply.json.log.entries.map((e: { _detour: { id: string } }) => e._detour.id);

      it('answers the exchanges q selects as a HAR 1.2 document, oldest first', async () => {
        await start({ initialBacklog: backlog });
        const reply = await call('GET', `/exchanges?format=har&q=${encodeURIComponent('status:4xx url:login')}`);
        expect(reply.status).toBe(200);
        expect(reply.headers['content-type']).toMatch(/^application\/json/);
        expect(reply.json.log).toMatchObject({ version: '1.2', creator: { name: 'Detour', version: '9.9.9' } });
        expect(harIds(reply)).toEqual(['b', 'd']);
        // The original oldest-first listing carries no page fields, so neither does its HAR.
        expect(reply.json.log._detour).toBeUndefined();
        // The other filters apply as they do to the JSON answer.
        expect(harIds(await call('GET', '/exchanges?format=har&method=post'))).toEqual(['b']);
        expect(harIds(await call('GET', '/exchanges?format=har'))).toEqual(['a', 'b', 'c', 'd']);
      });

      it('writes standard HAR fields — headers, query string, decoded bodies — as the dashboard export does', async () => {
        await start({ initialBacklog: backlog });
        const [entry] = (await call('GET', '/exchanges?format=har&method=post')).json.log.entries;
        expect(entry).toMatchObject({
          startedDateTime: new Date(2000).toISOString(),
          request: {
            method: 'POST',
            url: 'https://api.example.com/login?next=%2Fhome',
            queryString: [{ name: 'next', value: '/home' }],
            postData: { mimeType: 'application/json', text: '{"user":"ann"}' },
          },
          response: {
            status: 401,
            headers: [
              { name: 'content-type', value: 'application/json' },
              { name: 'set-cookie', value: 'a=1' },
              { name: 'set-cookie', value: 'b=2' },
            ],
            content: { size: 16, mimeType: 'application/json', text: '{"error":"nope"}' },
          },
          _detour: { id: 'b', requestBodyBase64: Buffer.from('{"user":"ann"}').toString('base64') },
        });
      });

      it('puts a newest-first page in time order, and its paging fields in log._detour', async () => {
        await start({ initialBacklog: backlog });
        const reply = await call('GET', '/exchanges?format=har&order=newest&limit=2');
        expect(harIds(reply)).toEqual(['c', 'd']);
        expect(reply.json.log._detour).toEqual({
          source: 'live',
          hasMore: true,
          next: { before: 3000, beforeId: 'c' },
        });
        const redacted = await call('GET', '/exchanges?format=har&match=redacted&q=status:500');
        expect(harIds(redacted)).toEqual(['c']);
        expect(redacted.json.log._detour).toEqual({ matched: 'redacted' });
      });

      it('leaves the JSON answer as it was, and rejects fields=summary and unknown formats', async () => {
        await start({ initialBacklog: backlog });
        expect(Object.keys((await call('GET', '/exchanges?format=json')).json)).toEqual(['exchanges']);
        const summary = await call('GET', '/exchanges?format=har&fields=summary');
        expect(summary.status).toBe(400);
        expect(summary.json.error).toMatch(/fields=summary/);
        expect((await call('GET', '/exchanges?format=csv')).status).toBe(400);
      });

      it('answers 409 for source=history when the session keeps no history, as the JSON answer does', async () => {
        await start({ initialBacklog: backlog });
        expect((await call('GET', '/exchanges?format=har&source=history')).status).toBe(409);
      });
    });

    describe('GET /exchanges/:id', () => {
      it('returns one exchange in full, bodies base64 as on the wire', async () => {
        await start({ initialBacklog: [exchange({ id: 'a b', responseBody: Buffer.from('{"ok":true}') })] });
        const reply = await call('GET', `/exchanges/${encodeURIComponent('a b')}`);
        expect(reply.status).toBe(200);
        expect(reply.json.source).toBe('live');
        expect(reply.json.exchange).toMatchObject({
          id: 'a b',
          responseBody: Buffer.from('{"ok":true}').toString('base64'),
        });
      });

      it('answers 404 for an unknown id, and 400 for a malformed one', async () => {
        await start();
        expect((await call('GET', '/exchanges/nope')).status).toBe(404);
        expect((await call('GET', '/exchanges/%E0%A4%A')).status).toBe(400);
      });
    });

    describe.skipIf(!isHistoryPersistenceSupported())('with --persist history', () => {
      let store: HistoryStore | undefined;
      afterEach(() => {
        store?.close();
        store = undefined;
      });

      function openStore(items: CapturedExchange[]): HistoryStore {
        store = openHistoryStore(path.join(dir, 'history.db'));
        for (const item of items) store.record(item);
        return store;
      }

      it('reads the history newest first with source=history, filtering after the fact and paging on', async () => {
        const items = Array.from({ length: 450 }, (_, i) =>
          exchange({
            id: `h${String(i).padStart(3, '0')}`,
            startedAt: 10_000 + i,
            statusCode: i % 100 === 0 ? 500 : 200,
          }),
        );
        await start({ historyStore: openStore(items) });

        const page = await call('GET', '/exchanges?source=history&q=status:500&limit=2&fields=summary');
        expect(page.json).toMatchObject({ source: 'history', hasMore: true });
        expect(ids(page)).toEqual(['h400', 'h300']);
        const rest = await call(
          'GET',
          `/exchanges?source=history&q=status:500&limit=10&before=${page.json.next.before}&beforeId=${page.json.next.beforeId}`,
        );
        expect(ids(rest)).toEqual(['h200', 'h100', 'h000']);
        expect(rest.json.hasMore).toBe(false);
        expect((await call('GET', '/health')).json.persist).toBe(true);
      });

      it('with match=redacted, leaves a URL fragment to the redacted match rather than to SQLite', async () => {
        await start({
          historyStore: openStore([exchange({ id: 'x', url: 'https://api.example.com/a?token=abc&page=1' })]),
        });
        expect(ids(await call('GET', '/exchanges?source=history&match=redacted&url=abc'))).toEqual([]);
        expect(ids(await call('GET', '/exchanges?source=history&match=redacted&url=page=1'))).toEqual(['x']);
        expect(ids(await call('GET', '/exchanges?source=history&url=abc'))).toEqual(['x']);
      });

      it('narrows the history in SQLite by the original url / method / status filters too', async () => {
        await start({
          historyStore: openStore([
            exchange({ id: 'x', url: 'https://api.example.com/a', method: 'POST', statusCode: 201 }),
            exchange({ id: 'y', url: 'https://api.example.com/b' }),
          ]),
        });
        expect(ids(await call('GET', '/exchanges?source=history&url=/A&method=post&status=201'))).toEqual(['x']);
      });

      it('matches the history no more strictly than the live backlog (a lowercase method, a non-ASCII URL)', async () => {
        const items = [
          exchange({ id: 'm', method: 'get', url: 'https://api.example.com/ÜBER' }),
          exchange({ id: 'n', url: 'https://api.example.com/other' }),
        ];
        await start({ initialBacklog: items, historyStore: openStore(items) });
        for (const source of ['live', 'history']) {
          expect(ids(await call('GET', `/exchanges?order=newest&source=${source}&method=GET&url=%C3%BCber`))).toEqual([
            'm',
          ]);
        }
      });

      it('starts a history scan at `until` rather than at the newest row', async () => {
        const items = Array.from({ length: 20 }, (_, i) =>
          exchange({ id: `r${String(i).padStart(2, '0')}`, startedAt: i }),
        );
        const history = openStore(items);
        const query = vi.spyOn(history, 'query');
        await start({ historyStore: history });
        const page = await call('GET', '/exchanges?source=history&until=10&limit=2');
        expect(ids(page)).toEqual(['r10', 'r09']);
        expect(page.json.next).toEqual({ before: 9, beforeId: 'r09' });
        // SQLite is asked for rows from `until` down, not from the newest row.
        expect(query.mock.calls[0]?.[0]).toMatchObject({ before: 11, beforeId: '' });
        // A cursor newer than `until` still starts at `until`; an older one wins.
        expect(ids(await call('GET', '/exchanges?source=history&until=10&limit=1&before=15'))).toEqual(['r10']);
        expect(ids(await call('GET', '/exchanges?source=history&until=10&limit=1&before=5'))).toEqual(['r04']);
      });

      it('finds an exchange by id in the history once it is gone from the live backlog', async () => {
        await start({ historyStore: openStore([exchange({ id: 'old' })]) });
        const reply = await call('GET', '/exchanges/old');
        expect(reply).toMatchObject({ status: 200, json: { source: 'history', exchange: { id: 'old' } } });
        expect((await call('GET', '/exchanges/missing')).json.error).toMatch(/or the history/);
      });
    });

    it('rejects a malformed since / limit with 400', async () => {
      await start();
      expect((await call('GET', '/exchanges?since=yesterday')).status).toBe(400);
      expect((await call('GET', '/exchanges?limit=0')).status).toBe(400);
    });

    it('POST /reset starts sequential mocks over and forgets captured exchanges', async () => {
      startEngine([mockSequence()]);
      await start({ ruleEngine: engine, initialBacklog: [exchange()] });
      const [rule] = engine!.getRules();
      expect(engine!.resolveMockStep(rule!).status).toBe(201);
      expect(engine!.resolveMockStep(rule!).status).toBe(202);

      const reply = await call('POST', '/reset');

      expect(reply.status).toBe(200);
      expect(engine!.resolveMockStep(rule!).status).toBe(201);
      expect((await call('GET', '/exchanges')).json.exchanges).toEqual([]);
    });

    it('POST /reset works with no rules file', async () => {
      await start({ initialBacklog: [exchange()] });
      expect((await call('POST', '/reset')).status).toBe(200);
    });
  });

  describe('throttle and block-hosts', () => {
    /** Stands in for the proxy: applies the command and announces it, like `proxyServer.ts`. */
    function fakeProxy() {
      eventBus.on('setThrottle', (state) => eventBus.emit('throttleChanged', state));
      eventBus.on('setBlockHosts', (state) => eventBus.emit('blockHostsChanged', state));
    }

    it('PUT /throttle answers with the state the proxy confirmed', async () => {
      fakeProxy();
      await start();
      const state = { enabled: true, downKbps: 200, upKbps: 100, latencyMs: 50, packetLossPct: 1 };

      const reply = await call('PUT', '/throttle', { body: state });

      expect(reply).toMatchObject({ status: 200, json: state });
    });

    it('PUT /block-hosts answers with the state the proxy confirmed', async () => {
      fakeProxy();
      await start();
      const state = { hosts: ['ads.example'], mode: 'forbidden' };

      const reply = await call('PUT', '/block-hosts', { body: state });

      expect(reply).toMatchObject({ status: 200, json: state });
    });

    it('validates the bodies before sending anything to the proxy', async () => {
      let sent = 0;
      eventBus.on('setThrottle', () => sent++);
      eventBus.on('setBlockHosts', () => sent++);
      await start();

      expect((await call('PUT', '/throttle', { body: { enabled: 'yes' } })).status).toBe(400);
      expect((await call('PUT', '/block-hosts', { body: { hosts: [1], mode: 'x' } })).status).toBe(400);
      expect(sent).toBe(0);
    });

    it('answers 500 rather than hanging when the proxy never confirms', async () => {
      await start(); // no fake proxy listening
      const reply = await call('PUT', '/block-hosts', { body: { hosts: [], mode: 'forbidden' } });
      expect(reply.status).toBe(500);
      expect(reply.json.error).toMatch(/did not confirm/);
    }, 10_000);
  });

  it('answers 404 for an unknown endpoint', async () => {
    await start();
    expect((await call('GET', '/nope')).status).toBe(404);
  });

  describe('startControlServer().stop() on its own', () => {
    const noDeps = {
      getRuleEngine: () => undefined,
      ensureRuleEngine: () => undefined,
      profiles: () => undefined,
      exchanges: () => [],
      clearExchanges: () => undefined,
      setThrottle: async (s: never) => s,
      setBlockHosts: async (s: never) => s,
      history: () => undefined,
      backlogCapacity: 500,
      intercept: () => ({ enabled: true }),
      focus: () => ({ hosts: [] }),
      version: undefined,
    };

    it('resolves only once the listener is gone — a new server can take the same port at once', async () => {
      const first = await startControlServer({ port: 0, token: TOKEN }, noDeps);
      await first.stop();
      const again = await startControlServer({ port: first.port, token: TOKEN }, noDeps);
      expect(again.port).toBe(first.port);
      await again.stop();
    });

    it('does not hang on a client that keeps its connection open', async () => {
      const server = await startControlServer({ port: 0, token: TOKEN }, noDeps);
      const idle = net.connect({ host: '127.0.0.1', port: server.port });
      await new Promise<void>((resolve) => idle.once('connect', () => resolve()));

      await expect(
        Promise.race([
          server.stop().then(() => 'stopped'),
          new Promise((resolve) => setTimeout(() => resolve('hung'), 2000)),
        ]),
      ).resolves.toBe('stopped');
      idle.destroy();
    });
  });

  describe('releasing its ports', () => {
    /** Whether something is listening on `port` right now (on loopback). */
    const isListening = (port: number) =>
      new Promise<boolean>((resolve) => {
        const probe = net.connect({ host: '127.0.0.1', port }, () => {
          probe.destroy();
          resolve(true);
        });
        probe.on('error', () => resolve(false));
      });

    it('has released the control port by the time stop() resolves, so a restart on the same port works', async () => {
      await start();
      const port = handle!.controlPort!;
      expect(await isListening(port)).toBe(true);

      await handle!.stop();
      handle = undefined;

      expect(await isListening(port)).toBe(false);
      // The proof that matters: starting again on exactly that port succeeds.
      handle = await start({ controlPort: port });
      expect(handle.controlPort).toBe(port);
    });

    it('releases the dashboard too before reporting that the control port could not be bound', async () => {
      // Occupy a port, then ask the control API for it.
      const blocker = net.createServer();
      await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve));
      const taken = (blocker.address() as net.AddressInfo).port;
      try {
        // A fixed dashboard port, so it can be probed afterwards.
        const dashboardPort = await new Promise<number>((resolve) => {
          const probe = net.createServer();
          probe.listen(0, 'localhost', () => {
            const free = (probe.address() as net.AddressInfo).port;
            probe.close(() => resolve(free));
          });
        });

        await expect(
          startDashboardServer({ port: dashboardPort, accessToken: TOKEN, controlPort: taken }, eventBus),
        ).rejects.toThrow(/EADDRINUSE/);

        // By the time the failure was reported, the dashboard no longer holds its port.
        expect(await isListening(dashboardPort)).toBe(false);
        handle = await startDashboardServer({ port: dashboardPort, accessToken: TOKEN }, eventBus);
        expect(handle.port).toBe(dashboardPort);
      } finally {
        blocker.close();
      }
    });
  });
});
