import { BodyCapture } from '../../../domain/exchange/bodyCapture';
import type { ExchangeRegistry } from '../../../domain/exchange/exchangeRegistry';
import { BandwidthState, transferDelayMs } from '../../../domain/throttle/bandwidth';
import type { ProxyRuntimeState } from '../../../usecase/proxyRuntimeState';
import { selectLastMatchingBodyRewriteRule } from '../../../usecase/selectBodyRewriteRule';
import type { DetourEventBus } from '../../eventBus';
import { installResponseBodyRewrite, tryReadBodyRewriteFile } from '../actionsRuntime';
import { attachCertificate, attachTiming, attachUpstreamProtocol } from '../attachTiming';
import type { OnRequestParams } from '../engine/types';
import { tryLoadScriptModule } from '../scriptModuleLoader';

export interface ResponseHandlerDeps {
  eventBus: DetourEventBus;
  runtimeState: ProxyRuntimeState;
  exchangeRegistry: ExchangeRegistry;
}

/**
 * The normal (non-breakpoint, non-`beforeResponse`-script) response path:
 * captures the upstream response for the dashboard, applies at most one
 * matching `rewrite` rule's response body replacement, and finalizes the
 * exchange once it's fully streamed to the client. A `breakpoint` or
 * `script` rule with response-phase work is instead fully handled by
 * `handleResponseBreakpoint`/`handleScriptResponseHook` from the earlier
 * `onResponseHeaders` hook (which needs to run *before* headers are
 * flushed) — this handler just steps aside for those (`return callback()`)
 * so the same exchange isn't captured/finalized twice.
 */
// eslint-disable-next-line max-lines-per-function -- response pipeline stage factory; tracked under issue #208 (issue #207)
export function createResponseHandler(deps: ResponseHandlerDeps): OnRequestParams {
  const { eventBus, runtimeState, exchangeRegistry } = deps;

  // eslint-disable-next-line max-lines-per-function -- response pipeline stage; tracked under issue #208 (issue #207)
  return function handleResponse(ctx, callback) {
    const context = exchangeRegistry.get(ctx.uuid);
    const exchange = context?.exchange;
    const terminal = context?.terminalRule;

    // Unlike the header/status rewrites above (moved ahead of these two
    // branches in `onResponseHeaders`), a matching rule's `response.body`
    // rewrite deliberately does NOT thread into a breakpoint/script
    // response here (Copilot review, PR #150): both already consume the
    // raw upstream body themselves, via their own `res.on('data', ...)`
    // listener rather than the `onResponseData`/`onResponseEnd` hook chain
    // `installResponseBodyRewrite` (below) uses — installing that hook
    // chain *as well* would mean two independent consumers of the same
    // response stream, each capable of writing to the client, risking a
    // corrupted double-written response. A breakpoint's live-edit payload
    // and a `beforeResponse` hook's `res.body` argument both still see
    // upstream's real, unrewritten body.
    if (terminal?.action.type === 'breakpoint' && terminal.action.response !== false) {
      // Fully handled by handleResponseBreakpoint from the onResponseHeaders
      // hook instead, which needs to pause *before* headers are flushed —
      // skip the normal capture/bookkeeping below entirely so it isn't done
      // twice (once here with an empty body, once there with the real one).
      return callback();
    }

    const snapshot = runtimeState.getSnapshot();
    if (terminal?.action.type === 'script') {
      // Load (or reuse the cached) module now to decide whether this rule
      // even has a `beforeResponse` hook — a rule with only `beforeRequest`
      // has nothing left to do at the response phase and falls through to
      // the normal capture/forwarding below, same as a `route`/no-op rule.
      const module = tryLoadScriptModule(terminal, {
        basePath: snapshot.ruleEngine!.basePath,
        allowExternalPaths: snapshot.ruleEngine!.allowExternalScriptPaths,
        allowScripts: snapshot.ruleEngine!.allowScripts,
        onError: (message) => eventBus.emit('error', { id: ctx.uuid, errorKind: 'RULE_SCRIPT_ERROR', message }),
      });
      if (module?.beforeResponse) {
        if (context) context.scriptModule = module;
        // Fully handled by handleScriptResponseHook from onResponseHeaders
        // instead (needs the response *before* headers are flushed — see
        // its doc comment), mirroring the breakpoint skip just above.
        return callback();
      }
      // No `beforeResponse` (or the module failed to load) — nothing will
      // consume the full request body `handleScriptRequestHook` stashed
      // for it; drop it here rather than leak it until `onError`.
      if (context) context.scriptRequestBody = undefined;
    }

    if (exchange && ctx.serverToProxyResponse) {
      exchange.statusCode = ctx.serverToProxyResponse.statusCode;
      exchange.statusMessage = ctx.serverToProxyResponse.statusMessage;
      exchange.responseHeaders = { ...ctx.serverToProxyResponse.headers };
    }

    // Every matching `rewrite` rule's `response.body` would each want to
    // buffer and replace the whole body — like the request side, only the
    // *last* one actually does (see `selectLastMatchingBodyRewriteRule`'s
    // doc comment for why chaining more than one isn't safe).
    const responseBodyRewriteRule = selectLastMatchingBodyRewriteRule(context?.rewriteRules ?? [], 'response');
    // Read a `setFile` now, before `onResponseHeaders` flushes the headers,
    // so a read failure can still fall back to forwarding upstream's body
    // (and its Content-Encoding) untouched — see `BodyRewrite.setFile`.
    let responseBodyRewrite =
      responseBodyRewriteRule?.action.type === 'rewrite' ? responseBodyRewriteRule.action.response?.body : undefined;
    let responseBodyFile: Buffer | undefined;
    if (responseBodyRewriteRule && responseBodyRewrite?.setFile !== undefined) {
      const file = tryReadBodyRewriteFile(responseBodyRewriteRule, 'response', {
        basePath: snapshot.ruleEngine!.basePath,
        allowExternalPaths: snapshot.ruleEngine!.allowExternalScriptPaths,
        onError: (message) => eventBus.emit('error', { id: ctx.uuid, errorKind: 'RULE_REWRITE_ERROR', message }),
      });
      if (file.ok) responseBodyFile = file.bytes;
      else responseBodyRewrite = undefined;
      if (context) context.responseBodyFile = responseBodyFile;
    }

    const throttleState = snapshot.throttleState;
    const responseCapture = new BodyCapture();
    // Throttle's download bandwidth cap/packet-loss simulation, applied
    // per-chunk as it streams to the client — see the upload side's
    // identical comment in `proxy.onRequest`. Skipped when a `rewrite`
    // rule is also rewriting this body: its own onResponseData hook is
    // registered *after* this one (right below), so if this hook reduced
    // every chunk to empty first, the rewrite would see nothing to rewrite.
    const throttleDownload =
      throttleState.enabled && (throttleState.downKbps > 0 || throttleState.packetLossPct > 0) && !responseBodyRewrite;
    const downBandwidth = new BandwidthState();
    ctx.onResponseData((_dataCtx, chunk, cb) => {
      if (exchange) {
        exchange.responseBodySize += chunk.length;
        responseCapture.add(chunk);
      }
      if (!throttleDownload) return cb(undefined, chunk);
      const delay = transferDelayMs(chunk.length, throttleState.downKbps, throttleState.packetLossPct, downBandwidth);
      if (delay > 0) setTimeout(() => cb(undefined, chunk), delay);
      else cb(undefined, chunk);
    });

    if (responseBodyRewrite) {
      installResponseBodyRewrite(
        ctx,
        responseBodyRewrite,
        (finalSize) => {
          if (exchange) exchange.responseBodySize = finalSize;
        },
        responseBodyFile,
      );
    }

    ctx.onResponseEnd((_endCtx, cb) => {
      if (exchange) {
        // Reflect a status rewrite applied in the onResponseHeaders hook above.
        if (ctx.serverToProxyResponse) exchange.statusCode = ctx.serverToProxyResponse.statusCode;
        exchange.finishedAt = Date.now();
        exchange.durationMs = exchange.finishedAt - exchange.startedAt;
        attachTiming(exchange, ctx);
        attachCertificate(exchange, ctx);
        attachUpstreamProtocol(exchange, ctx);
        // Captures the pre-rewrite body — the dashboard shows what actually
        // came from upstream, not what a rewrite rule replaced it with. The
        // exception is a `setFile` body: the headers shown have already
        // lost upstream's Content-Encoding (see `responseBodyFile`), so the
        // upstream bytes couldn't be decoded against them, and the file is
        // what the client actually received.
        (responseBodyFile ? BodyCapture.of(responseBodyFile) : responseCapture).applyTo(exchange, 'response');
        eventBus.emit('response', exchange);
      }
      exchangeRegistry.finalize(ctx.uuid);
      cb();
    });

    return callback();
  };
}
