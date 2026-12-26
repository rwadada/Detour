import { deleteHeader } from '../../domain/exchange/headers';
import { applyBodyRewrite } from '../../domain/rules/bodyRewrite';
import { applyHeaderRewrite } from '../../domain/rules/headerRewrite';
import { type MockResponse } from '../../domain/rules/mockResponse';
import { applyPathRewrite } from '../../domain/rules/pathRewrite';
import { applyQueryRewrite } from '../../domain/rules/queryRewrite';
import { computeRouteTarget } from '../../domain/rules/routeAction';
import { resolveRulePath } from '../../domain/rules/safeRulePath';
import type { ScriptModule } from '../../domain/rules/scriptAction';
import type { BodyRewrite, MockAction, RewriteAction, RouteAction, Rule, ScriptAction } from '../../domain/rules/types';
import { readBodyRewriteFile } from '../../usecase/readBodyRewriteFile';
import { resolveMockAction } from '../../usecase/resolveMockAction';
import { resolveMockDirAction } from '../../usecase/resolveMockDirAction';
import { fsMockBodyDirReader } from '../fs/mockBodyDirReader';
import { fsMockBodyFileReader } from '../fs/mockBodyFileReader';
import { fsScriptModuleLoader } from '../fs/scriptModuleLoader';
import type { IContext } from './engine/types';

export type { MockResponse };

/**
 * Resolves a `mock` action's `body`/`bodyFile` into bytes, reading
 * `bodyFile` (if set) off disk via `fsMockBodyFileReader` — see
 * `resolveMockAction`/`buildMockResponse` for the actual assembly logic.
 * `allowExternalPaths` gates whether `bodyFile` may resolve outside
 * `basePath` — see `resolveRulePath`'s doc comment (issue #98). A
 * `bodyDir` action is answered from the file its request path names, so it
 * needs `requestPath` (the raw URL path; see `resolveMockDirAction`).
 */
export function resolveMockResponse(
  action: MockAction,
  basePath: string,
  allowExternalPaths = false,
  requestPath = '/',
): MockResponse {
  if (action.bodyDir !== undefined) {
    return resolveMockDirAction(action, { basePath, dirReader: fsMockBodyDirReader, allowExternalPaths, requestPath });
  }
  return resolveMockAction(action, basePath, fsMockBodyFileReader, allowExternalPaths);
}

/**
 * Responds to the client directly, without ever contacting the upstream
 * server. Callers must not call the `onRequest` callback afterwards —
 * per `ProxyEngine`'s convention, leaving it uncalled is what stops the
 * request from being forwarded.
 */
export function sendMockResponse(ctx: IContext, mock: MockResponse): void {
  // Drain (and discard) any request body still in flight so the client
  // socket isn't left waiting on us before it can be reused.
  ctx.clientToProxyRequest.resume();
  // HTTP/2 has no status-line reason phrase — Node's h2 compat
  // `Http2ServerResponse.writeHead` only accepts the 2-arg form.
  if (mock.statusMessage !== undefined && ctx.clientToProxyRequest.httpVersionMajor !== 2) {
    ctx.proxyToClientResponse.writeHead(mock.status, mock.statusMessage, mock.headers);
  } else {
    ctx.proxyToClientResponse.writeHead(mock.status, mock.headers);
  }
  ctx.proxyToClientResponse.end(mock.body);
}

/**
 * Ends a mocked exchange without ever sending a response, per a `mock`
 * action's `simulate`. `'close'` destroys the client socket immediately,
 * so the client sees a connection reset; `'timeout'` deliberately does
 * nothing, leaving the connection open so the client hangs until it hits
 * its own read timeout. Same calling convention as `sendMockResponse`:
 * callers must not call the `onRequest` callback afterwards.
 */
export function sendMockSimulate(ctx: IContext, simulate: 'timeout' | 'close'): void {
  // Drain (and discard) any request body still in flight, same as sendMockResponse.
  ctx.clientToProxyRequest.resume();
  if (simulate === 'close') {
    ctx.proxyToClientResponse.destroy();
  }
  // 'timeout': no-op — the connection is intentionally left hanging.
}

/**
 * Resolves a `script` action's `path` (relative to rules.json) and loads
 * the module — see `fsScriptModuleLoader` for the loading/caching
 * mechanics. `allowExternalPaths` gates whether `path` may resolve outside
 * `basePath` — see `resolveRulePath`'s doc comment (issue #98): without it,
 * a rules.json that can point `path` anywhere on disk is arbitrary code
 * execution with detour's own process permissions.
 */
export function loadScriptModule(action: ScriptAction, basePath: string, allowExternalPaths = false): ScriptModule {
  const resolved = resolveRulePath(basePath, action.path, 'script.path', allowExternalPaths);
  return fsScriptModuleLoader.load(resolved);
}

/** Redirects the outbound connection to a different host/port than the one the client addressed — see `computeRouteTarget` for the underlying decision. */
export function applyRouteAction(ctx: IContext, action: RouteAction): void {
  const opts = ctx.proxyToServerRequestOptions;
  if (!opts) return;
  const target = computeRouteTarget(action, { port: opts.port, isSSL: ctx.isSSL });
  opts.host = target.host;
  if (target.port !== undefined) opts.port = target.port;
  if (target.hostHeader !== undefined) opts.headers['host'] = target.hostHeader;
}

/**
 * Buffers the whole outgoing request body, rewrites it, and writes the
 * result once the client has finished sending. The caller is responsible
 * for dropping the upstream Content-Length header beforehand, since the
 * rewritten body's length isn't known until the original has fully arrived.
 */
function installRequestBodyRewrite(ctx: IContext, rewrite: BodyRewrite, setFileBytes?: Buffer): void {
  const chunks: Buffer[] = [];
  ctx.onRequestData((_dataCtx, chunk, cb) => {
    chunks.push(chunk);
    return cb(undefined, Buffer.alloc(0));
  });
  ctx.onRequestEnd((_endCtx, cb) => {
    const rewritten = applyBodyRewrite(Buffer.concat(chunks), rewrite, setFileBytes);
    if (rewritten.length > 0) ctx.proxyToServerRequest?.write(rewritten);
    return cb();
  });
}

/**
 * Buffers the whole incoming response body, rewrites it, and writes the
 * result to the client once the upstream response has finished.
 * `onFinalSize` reports the byte count actually sent, for logging.
 * `setFileBytes` is `rewrite.setFile`'s contents, already read by the
 * caller (see `tryReadBodyRewriteFile`).
 */
export function installResponseBodyRewrite(
  ctx: IContext,
  rewrite: BodyRewrite,
  onFinalSize?: (size: number) => void,
  setFileBytes?: Buffer,
): void {
  const chunks: Buffer[] = [];
  ctx.onResponseData((_dataCtx, chunk, cb) => {
    chunks.push(chunk);
    return cb(undefined, Buffer.alloc(0));
  });
  ctx.onResponseEnd((_endCtx, cb) => {
    const rewritten = applyBodyRewrite(Buffer.concat(chunks), rewrite, setFileBytes);
    onFinalSize?.(rewritten.length);
    if (rewritten.length > 0) ctx.proxyToClientResponse.write(rewritten);
    return cb();
  });
}

/**
 * Applies a rewrite rule's path/query-string/header changes, and sets up
 * body rewriting if requested. `bodySetFileBytes` is `rewrite.body.setFile`'s
 * contents, already read by the caller (see `tryReadBodyRewriteFile`).
 */
export function applyRequestRewrite(
  ctx: IContext,
  rewrite: NonNullable<RewriteAction['request']>,
  bodySetFileBytes?: Buffer,
): void {
  const opts = ctx.proxyToServerRequestOptions;
  if (!opts) return;
  applyPathRewrite(opts, rewrite.path);
  applyQueryRewrite(opts, rewrite.query);
  applyHeaderRewrite(opts.headers, rewrite.headers);
  if (rewrite.body) {
    // The rewritten body's length is unknown up front; send chunked instead.
    // A case-insensitive delete: `applyHeaderRewrite` above just applied
    // `rewrite.headers.set`, which can spell this header with any casing
    // (e.g. `Content-Length`), and a plain bracket delete would miss it.
    deleteHeader(opts.headers, 'content-length');
    // A `setFile` body is the file's plain bytes, so a client's own
    // Content-Encoding (a gzip'd upload, say) no longer describes it.
    if (bodySetFileBytes) deleteHeader(opts.headers, 'content-encoding');
    installRequestBodyRewrite(ctx, rewrite.body, bodySetFileBytes);
  }
}

/** The outcome of `tryReadBodyRewriteFile`: `ok: false` means `setFile` was set but couldn't be read (already reported). */
export type BodyRewriteFileResult = { ok: true; bytes: Buffer | undefined } | { ok: false };

/**
 * Reads a `rewrite` rule's `request.body.setFile`/`response.body.setFile`
 * off disk, reporting (via `onError`) rather than throwing if it's missing,
 * unreadable or resolves outside rules.json's directory — same philosophy as
 * `tryResolveMock`/`tryLoadScriptModule`: a broken rule shouldn't take down
 * the proxy. On `ok: false` the caller leaves that body untouched (see
 * `BodyRewrite.setFile`'s doc comment). `ok: true` with `bytes: undefined`
 * means the rule has no `setFile` at all.
 *
 * Read on every call, not cached, so an edit to the file shows up on the
 * very next matching exchange.
 */
export function tryReadBodyRewriteFile(
  rule: Rule,
  side: 'request' | 'response',
  options: { basePath: string; allowExternalPaths: boolean; onError: (message: string) => void },
): BodyRewriteFileResult {
  if (rule.action.type !== 'rewrite') return { ok: true, bytes: undefined };
  const body = rule.action[side]?.body;
  if (body?.setFile === undefined) return { ok: true, bytes: undefined };
  try {
    return {
      ok: true,
      bytes: readBodyRewriteFile(body, side, {
        basePath: options.basePath,
        fileReader: fsMockBodyFileReader,
        allowExternalPaths: options.allowExternalPaths,
      }),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    options.onError(
      `rule "${rule.name}": failed to read ${side}.body.setFile "${body.setFile}": ${message} — the ${side} body was left unchanged`,
    );
    return { ok: false };
  }
}

/**
 * Applies a rewrite rule's response status/header changes. Must run from
 * the proxy-level `onResponseHeaders` hook (see proxyServer.ts) — the only
 * point at which status/headers can still be edited, since ProxyEngine
 * flushes them to the client as soon as that hook's callback fires.
 *
 * When `rewrite.body` is set, `installResponseBodyRewrite` (registered
 * separately, from `proxyServer.ts`'s `onRequest` handler, for onResponseData
 * ordering reasons — see its call site) will change the response's byte
 * count, so the upstream `content-length` is dropped here too, same as
 * `applyRequestRewrite` does for the request side — rather than relying
 * solely on ProxyEngine's own generic re-framing (`onUpstreamResponse`'s
 * `responseContentPotentiallyModified` check), which runs *before* this
 * hook and so wouldn't survive a `rewrite.headers` edit re-adding the header.
 */
export function applyResponseHeaderRewrite(ctx: IContext, rewrite: NonNullable<RewriteAction['response']>): void {
  const res = ctx.serverToProxyResponse;
  if (!res) return;
  if (rewrite.status !== undefined) res.statusCode = rewrite.status;
  applyHeaderRewrite(res.headers, rewrite.headers);
  if (rewrite.body) deleteHeader(res.headers, 'content-length');
}
