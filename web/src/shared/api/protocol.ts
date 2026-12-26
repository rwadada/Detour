/**
 * Mirrors `src/domain/dashboard/protocol.ts` (`DashboardServerMessage`,
 * `DashboardClientMessage`) and `src/domain/exchange/types.ts`
 * (`CapturedExchange`) on the backend. Duplicated by hand rather than
 * imported across the package boundary — the dashboard builds standalone
 * with Vite and isn't set up with TS project references into the CLI
 * package.
 *
 * Keep it in sync when the wire format changes: `npm run typecheck` runs
 * `tsconfig.protocol-parity.json` (see `protocol-parity/check.ts`), which
 * fails — naming the message `type` — when a message or one of its fields
 * differs between the two copies, or is missing from one. The page may be
 * the looser side (an optional field an older server does not send), never
 * the other way.
 */
/** A Node-style headers object (values may be a string or multi-value string array, e.g. `set-cookie`). */
export type HeaderMap = Record<string, string | string[] | undefined>;

/** Mirrors `src/domain/exchange/types.ts`'s `ExchangeTiming` (issues #140, #162). */
export interface ExchangeTiming {
  dnsMs?: number;
  tcpMs?: number;
  tlsMs?: number;
  ttfbMs?: number;
  transferMs?: number;
  connectionReused?: boolean;
}

/** Mirrors `src/domain/exchange/types.ts`'s `ClientProcessInfo` (issue #147). */
export interface ClientProcessInfo {
  pid: number;
  name: string;
}

/** Mirrors `src/domain/exchange/types.ts`'s `UpstreamCertificate` (issue #160). */
export interface UpstreamCertificate {
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  subjectAltName?: string;
  fingerprint256: string;
  authorized: boolean;
  authorizationError?: string;
  fromReusedConnection?: boolean;
}

export interface CapturedExchange {
  id: string;
  method: string;
  url: string;
  host: string;
  isSSL: boolean;
  /** See `src/domain/exchange/types.ts`'s `CapturedExchange.protocol` (issue #16). */
  protocol: 'HTTP/1.1' | 'HTTP/2';
  /** Which protocol the proxy→upstream leg actually spoke (issue #166) — see `src/domain/exchange/types.ts`'s `CapturedExchange.upstreamProtocol`. Independent of `protocol` above. */
  upstreamProtocol?: 'HTTP/1.1' | 'HTTP/2';
  requestHeaders: HeaderMap;
  requestBodySize: number;
  requestBody?: string;
  requestBodyTruncated?: boolean;
  startedAt: number;

  statusCode?: number;
  statusMessage?: string;
  responseHeaders?: HeaderMap;
  responseBodySize: number;
  responseBody?: string;
  responseBodyTruncated?: boolean;
  finishedAt?: number;
  durationMs?: number;
  timing?: ExchangeTiming;
  /** The upstream server's real TLS certificate (issue #160) — see `UpstreamCertificate`. Undefined for plain HTTP, and for HTTPS whose handshake never completed. */
  certificate?: UpstreamCertificate;
  /** The local process that sent this request, when known (issue #147, macOS-only) — see `src/domain/exchange/types.ts`'s `CapturedExchange.clientProcess`. */
  clientProcess?: ClientProcessInfo;

  error?: string;
  ruleName?: string;
  /** Set on an exchange produced by Replay / Edit & Send (issue #214): the `id` of the exchange it was sent from. */
  replayOf?: string;
  /** Set only on the transient snapshot sent alongside a `breakpoint` message: which phase this exchange is currently paused at. Cleared on the next `request`/`response` update once resumed/aborted. */
  breakpoint?: 'request' | 'response';
  /** A raw TLS passthrough tunnel (Intercept off / host outside Focus) rather than a decrypted exchange — see `src/domain/exchange/types.ts`'s `CapturedExchange.passthrough`. Every field beyond the identifying/timing ones is a meaningless placeholder when this is set. */
  passthrough?: true;
}

/**
 * The `response` message's payload — see `src/domain/exchange/types.ts`'s
 * `ExchangeResponsePatch` (issue #165's Proposal C). Everything a full
 * `CapturedExchange` carries except `requestBody`/`requestHeaders`, already
 * received in full via this same id's earlier `request` message. Merged
 * onto the exchange already held for `id` by `createExchangeStore.ts`'s
 * `mergeResponsePatch` — never used as a `CapturedExchange` on its own.
 */
export type ExchangeResponsePatch = Omit<CapturedExchange, 'requestBody' | 'requestHeaders'>;

export interface ProxyErrorEvent {
  id?: string;
  errorKind: string;
  message: string;
}

export interface BreakpointRequestPayload {
  phase: 'request';
  id: string;
  method: string;
  path: string;
  headers: Record<string, string>;
  body?: string;
  bodyTruncated: boolean;
}

export interface BreakpointResponsePayload {
  phase: 'response';
  id: string;
  status: number;
  statusMessage?: string;
  headers: Record<string, string>;
  body?: string;
  bodyTruncated: boolean;
}

export type BreakpointPayload = BreakpointRequestPayload | BreakpointResponsePayload;

export interface BreakpointRequestEdits {
  method?: string;
  path?: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface BreakpointResponseEdits {
  status?: number;
  statusMessage?: string;
  headers?: Record<string, string>;
  body?: string;
}

export type BreakpointResumeCommand =
  | { id: string; phase: 'request'; action: 'resume'; edits?: BreakpointRequestEdits }
  | { id: string; phase: 'request'; action: 'abort' }
  | { id: string; phase: 'response'; action: 'resume'; edits?: BreakpointResponseEdits }
  | { id: string; phase: 'response'; action: 'abort' };

/** Whether the proxy is actively intercepting traffic — see `src/types.ts`'s `InterceptState`. */
export interface InterceptState {
  enabled: boolean;
}

/** The current "Focus" host allowlist — see `src/types.ts`'s `FocusState`. */
export interface FocusState {
  hosts: string[];
}

/**
 * Auto TLS passthrough (issue #302): whether it is on for this session, and the client/host/port targets
 * relayed untouched right now because their client refused Detour's certificate.
 */
export interface AutoPassthroughState {
  enabled: boolean;
  entries: AutoPassthroughEntry[];
  /** How many targets are recorded in all — `entries` holds at most the 100 soonest to lapse, in that order. */
  total: number;
}

export interface AutoPassthroughEntry {
  /** The refusing client's address; absent when the proxy couldn't tell. */
  clientAddress?: string;
  host: string;
  port: number;
  /** How long until the record lapses and the target is MITM'd again, as of when the message was sent — relative, so a client counts it down on its own clock without the two clocks having to agree. */
  remainingMs: number;
}

/** The current "Throttle" network-simulation profile — see `src/types.ts`'s `ThrottleState`. */
export interface ThrottleState {
  enabled: boolean;
  downKbps: number;
  upKbps: number;
  latencyMs: number;
  packetLossPct: number;
}

/** The current "Block Hosts" denylist — see `src/types.ts`'s `BlockHostsState`. */
export interface BlockHostsState {
  hosts: string[];
  mode: 'forbidden' | 'reset';
}

/** A single captured WebSocket frame — see `src/domain/exchange/types.ts`'s `WebSocketFrameRecord` (issue #17). */
export interface WebSocketFrameRecord {
  type: 'message' | 'ping' | 'pong';
  direction: 'toServer' | 'toClient';
  binary: boolean;
  size: number;
  at: number;
  data?: string;
  truncated?: boolean;
}

/** A WebSocket connection tunneled through the proxy — see `src/domain/exchange/types.ts`'s `CapturedWebSocketConnection` (issue #17). */
export interface CapturedWebSocketConnection {
  id: string;
  url: string;
  host: string;
  isSSL: boolean;
  requestHeaders: HeaderMap;
  openedAt: number;
  frames: WebSocketFrameRecord[];
  frameCount: number;
  framesTruncated: boolean;
  closedAt?: number;
  durationMs?: number;
  closeCode?: number;
  closeReason?: string;
  closedByServer?: boolean;
  error?: string;
}

/** Mirrors `src/domain/rules/types.ts`'s `Rule`/`RulesFile` (issue #19's Rules editor). */
export interface RuleMatch {
  method?: string | string[];
  url?: string;
  urlRegex?: string;
  urlRegexFlags?: string;
}

export interface HeaderRewrite {
  set?: Record<string, string>;
  remove?: string[];
}

export interface QueryRewrite {
  set?: Record<string, string>;
  remove?: string[];
}

export interface BodyReplace {
  find: string;
  replacement: string;
  regex?: boolean;
  flags?: string;
}

export interface BodyRewrite {
  set?: unknown;
  /** Path to a local file (relative to rules.json) whose contents replace the body. The request still goes upstream. */
  setFile?: string;
  replace?: BodyReplace[];
  merge?: unknown;
}

/** Rewrites a request URL's path — e.g. a path parameter like the `1` in `/users/1`. `query` only ever touches what comes after `?`. */
export interface PathRewrite {
  set?: string;
  replace?: BodyReplace[];
}

export interface MockAction {
  type: 'mock';
  status?: number;
  statusMessage?: string;
  headers?: Record<string, string>;
  body?: unknown;
  bodyFile?: string;
  /** Folder (relative to rules.json) to serve files from, picked by the request's URL path. See `MockAction.bodyDir` in domain/rules/types.ts. */
  bodyDir?: string;
  /** URL path prefix removed before the lookup under `bodyDir`. Defaults to "/". */
  bodyDirPrefix?: string;
  delayMs?: number;
  simulate?: 'timeout' | 'close';
  /**
   * A sequence of response overrides consumed one per match of this rule
   * (issue #181). Not editable from `ActionFields`' form yet — round-trips
   * unchanged through it either way (its `patch()` spreads onto the full
   * existing action), and is fully editable via the "Edit as JSON" escape
   * hatch. See `MockAction.responses`'s doc comment in
   * `src/domain/rules/types.ts` for the full semantics.
   */
  responses?: MockStep[];
}

/**
 * One entry in a `mock` action's `responses` sequence — see
 * `MockAction.responses`'s doc comment. Not exported: nothing outside this
 * file needs it yet (see `responses`'s own comment on why), unlike its
 * domain-side counterpart in `src/domain/rules/types.ts`, which
 * `mockSequence.ts` does import.
 */
type MockStep = Omit<MockAction, 'type' | 'responses'>;

export interface RouteAction {
  type: 'route';
  host: string;
  port?: number;
  preserveHostHeader?: boolean;
}

export interface RewriteAction {
  type: 'rewrite';
  request?: { path?: PathRewrite; query?: QueryRewrite; headers?: HeaderRewrite; body?: BodyRewrite };
  response?: { status?: number; headers?: HeaderRewrite; body?: BodyRewrite };
}

export interface BreakpointAction {
  type: 'breakpoint';
  request?: boolean;
  response?: boolean;
}

export interface ScriptAction {
  type: 'script';
  path: string;
}

export type RuleAction = MockAction | RouteAction | RewriteAction | BreakpointAction | ScriptAction;

export interface Rule {
  name: string;
  enabled?: boolean;
  match: RuleMatch;
  action: RuleAction;
}

export interface RulesFile {
  $schema?: string;
  /** Best-effort marker of which saved rule profile was last applied/saved-as onto this content, if any — see `src/domain/rules/types.ts`'s `RulesFile.$activeProfile`. Not a guarantee the content still equals that profile's: reliably cleared by a Save from this dashboard's own Rules editor, but an external hand-edit that leaves the field alone keeps reporting it regardless of what actually changed. */
  $activeProfile?: string;
  rules: Rule[];
}

/** Mirrors `src/domain/rules/profile.ts`'s `RuleProfileSummary` (issue #19's Rules Profiles). */
export interface RuleProfileSummary {
  name: string;
  ruleCount: number;
  updatedAt: number;
}

/** Mirrors `src/domain/rules/unreachableRules.ts`'s `UnreachableRuleWarning` — a rule that can never run because an earlier `mock`/`route`/`breakpoint`/`script` rule already matches every request it would, and stops evaluation there first. */
export interface UnreachableRuleWarning {
  ruleName: string;
  ruleIndex: number;
  blockedByName: string;
  blockedByIndex: number;
  message: string;
}

/** Mirrors `src/domain/rules/scriptGate.ts`'s `ScriptGateWarning` (issue #161) — a `script` rule that's present but currently skipped because `--allow-scripts` isn't on. */
export interface ScriptGateWarning {
  ruleName: string;
  ruleIndex: number;
  message: string;
}

/** Mirrors `src/domain/dashboard/protocol.ts`'s `HistoryFilters` (issue #144). Every field optional — omitted means "no restriction". */
export interface HistoryFilters {
  method?: string;
  host?: string;
  urlContains?: string;
  statusMin?: number;
  statusMax?: number;
}

/** Mirrors `src/domain/dashboard/protocol.ts`'s `HistoryQuery`. */
export interface HistoryQuery extends HistoryFilters {
  before?: number;
  /** Paired with `before` (a same-millisecond tie-breaker) — see the server-side `HistoryQuery`'s own doc comment. */
  beforeId?: string;
  limit: number;
}

/**
 * The persistent `detour start` defaults — see `src/domain/dashboard/protocol.ts`'s `UserConfigState`.
 * Both fields take effect on the *next* `detour start`, never this running instance.
 */
export interface UserConfigState {
  defaultDetach: boolean;
  lanAccess: boolean;
  /** Whether a dashboard password is currently required (issue #66) — never the hash/plaintext itself, just whether one is set. Takes effect immediately for new connections, unlike `defaultDetach`/`lanAccess` above. */
  dashboardPasswordSet: boolean;
}

/**
 * Mirrors `src/domain/dashboard/protocol.ts`'s `PROTOCOL_VERSION` (issue
 * #209): the wire-protocol version this page was built for. The server sends
 * its own in `proxyInfo`; a difference means a stale (cached/PWA) page or an
 * older server, and the dashboard says so instead of misbehaving silently.
 * A test on the CLI side (`protocolVersion.test.ts`) fails if the two drift.
 */
export const PROTOCOL_VERSION = 1;

/** Mirrors `src/domain/dashboard/protocol.ts`'s `ReplayOverrides` (issue #214): what Edit & Send changes before re-sending; absent fields keep the original's value. */
export interface ReplayOverrides {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  /** Base64. */
  body?: string;
}

export type DashboardServerMessage =
  /** Sent once, right after connecting: the proxy port this dashboard session is fronting (issue #24's sidebar Proxy URL / QR code). `insecureUpstream` (issue #160) is this session's `--insecure-upstream` setting, fixed for its whole lifetime — optional since an older server predating this field won't send it, in which case it's safe to read as `false` (that server build had no such flag to turn on). */
  | { type: 'proxyInfo'; proxyPort: number; insecureUpstream?: boolean; protocolVersion?: number }
  /** Sent once, right after connecting (issue #66): every LAN address this machine has — the proxy always binds to every interface, so this is non-empty regardless of `--lan`/`lanAccess`. `dashboardOnLan` says whether the dashboard is *also* bound to every interface right now (only then does a Dashboard URL, not just a Proxy one, make sense for each address) — optional since an older server predating that field won't send it (see `createProxyInfoStore`'s fallback for how that's handled). Powers the sidebar's LAN Access section. */
  | { type: 'lanInfo'; addresses: string[]; dashboardOnLan?: boolean }
  /** Sent instead of the usual just-connected snapshot when a dashboard password is configured and this socket hasn't supplied it yet (issue #66) — reply with `login`. Never sent at all when no password is configured. */
  | { type: 'authRequired'; method?: 'password' | 'token' }
  /** A `login` message's password didn't match — still unauthenticated, can retry. */
  | { type: 'authFailed' }
  | { type: 'backlog'; items: CapturedExchange[] }
  | { type: 'wsBacklog'; items: CapturedWebSocketConnection[] }
  | { type: 'request'; exchange: CapturedExchange }
  /** `exchange` is a patch, not the full exchange — see `ExchangeResponsePatch`'s own doc comment. */
  | { type: 'response'; exchange: ExchangeResponsePatch }
  | { type: 'error'; event: ProxyErrorEvent }
  | { type: 'breakpoint'; exchange: CapturedExchange; payload: BreakpointPayload }
  | { type: 'intercept'; state: InterceptState }
  | { type: 'focus'; state: FocusState }
  | { type: 'throttle'; state: ThrottleState }
  | { type: 'blockHosts'; state: BlockHostsState }
  | { type: 'wsOpen'; connection: CapturedWebSocketConnection }
  | { type: 'wsFrame'; connection: CapturedWebSocketConnection }
  | { type: 'wsClose'; connection: CapturedWebSocketConnection }
  /** The currently active rules.json contents — `null` when no rules file is configured for this session. `unreachableWarnings`/`scriptWarnings` are computed against this same `data` (empty when it's `null`), not any unsaved Rules editor draft. */
  | {
      type: 'rules';
      data: RulesFile | null;
      unreachableWarnings: UnreachableRuleWarning[];
      scriptWarnings: ScriptGateWarning[];
    }
  /** The saved rule profiles available to switch to or apply. */
  | { type: 'ruleProfiles'; profiles: RuleProfileSummary[] }
  /** The current persistent `detour start` defaults — sent once on connect and again after every `setUserConfig`. */
  | { type: 'userConfig'; state: UserConfigState }
  /**
   * JSON descriptor of the `--proto` schema loaded for this session
   * (`protobufjs`'s `Root.toJSON()` output) — reconstructed client-side via
   * `protobufjs/light`'s `Root.fromJSON()` to decode a gRPC exchange's
   * message frames. `null` when no `--proto` was given. Sent once, right
   * after connecting — a `.proto` schema doesn't live-reload.
   */
  | { type: 'protoSchema'; schema: Record<string, unknown> | null }
  /** Sent once, right after connecting (issue #144): whether this session was started with `--persist` — lets the dashboard hide the History feature when it would always come back empty. */
  | { type: 'historyStatus'; enabled: boolean }
  /**
   * Sent right after connecting and again whenever the periodic release check
   * finds something new: what version this instance runs and the newest
   * release (`latest` is null when it couldn't be determined — offline, rate
   * limited, or the check is disabled). `canUpdate` is per connection: true
   * only when this install can upgrade itself *and* this client is allowed to
   * trigger it (loopback, or a password-authenticated session) — otherwise
   * the UI can only point the user at `detour update` in a terminal.
   */
  | {
      type: 'updateInfo';
      current: string;
      latest: string | null;
      updateAvailable: boolean;
      canUpdate: boolean;
      /** Why `latest` is null — what the release lookup failed on ("GitHub returned HTTP 403 …"). Absent when the lookup worked. */
      failure?: string;
    }
  /**
   * Whether this process is keeping `adb reverse` in place for USB Android devices (`--adb-reverse`),
   * and how many are connected right now. Sent to a client on connect and to every client when it changes.
   * `canChange` is per socket: only a client that proved the dashboard password or access token may turn it
   * on or off (it runs `adb` on this machine), everyone else sees the state read-only.
   */
  | { type: 'adbReverseState'; enabled: boolean; usbDevices: number; port: number; canChange: boolean }
  /** Auto TLS passthrough's state (issue #302), on connect and whenever a target is recorded or forgotten. An entry past its `expiresAt` has lapsed without a new message. */
  | { type: 'autoPassthrough'; state: AutoPassthroughState }
  /** Answer to `startUpdate`, sent to the requesting socket only. `started` means the detached updater was launched; this process is about to be stopped and relaunched by it. */
  | { type: 'updateStatus'; state: 'started' | 'rejected' | 'failed'; message?: string }
  /** Answers a `queryHistory` request (issue #144) with one page of persisted exchanges, newest-first. `requestId` echoes the request. Sent to the requesting socket only, never broadcast. */
  | { type: 'historyResult'; requestId: string; items: CapturedExchange[]; hasMore: boolean };

export type DashboardClientMessage =
  /** Answers an `authRequired` message with the password the user typed (issue #66). The server replies with either the normal just-connected snapshot (success) or `authFailed`. Ignored — like every other message type — before the socket has authenticated. */
  | { type: 'login'; password: string }
  | { type: 'breakpointResume'; command: BreakpointResumeCommand }
  | { type: 'setIntercept'; enabled: boolean }
  | { type: 'setFocus'; hosts: string[] }
  | { type: 'setThrottle'; state: ThrottleState }
  | { type: 'setBlockHosts'; state: BlockHostsState }
  /** Saves edits to the currently active rules.json (Rules editor). */
  | { type: 'setRules'; data: RulesFile }
  /** Creates a new saved rule profile from a template. */
  | { type: 'createRuleProfile'; name: string; template: 'blank' | 'sample' }
  /** Saves the currently active rules.json as a named profile. */
  | { type: 'saveActiveRulesAsProfile'; name: string }
  /** Loads a saved profile's rules into the currently active rules.json. */
  | { type: 'applyRuleProfile'; name: string }
  /** Re-sends a previously captured exchange for real (Replay). The result appears as a normal new `request`/`response` pair, not a dedicated message type. */
  | { type: 'replay'; exchange: CapturedExchange; overrides?: ReplayOverrides }
  /** Persists a change to `~/.detour/config.json`, merged into the existing file (setting one field never clobbers the other). */
  | { type: 'setUserConfig'; state: Partial<UserConfigState> }
  /** Sets (or, with `null`, clears) the dashboard password (issue #66). Only meaningful from an already-authenticated socket. */
  | { type: 'setDashboardPassword'; password: string | null }
  /** Requests one page of persisted exchange history (issue #144), answered by a `historyResult` carrying the same `requestId`. */
  | { type: 'queryHistory'; requestId: string; query: HistoryQuery }
  /** Runs `detour update --yes` detached (stop, `brew upgrade`, relaunch on the new version). Only honored for a loopback or password-authenticated socket on an install that can update itself; answered by `updateStatus`. */
  | { type: 'startUpdate' }
  /** Re-runs the release lookup now instead of waiting out the cache; answered by a fresh `updateInfo`. No-op when update checking isn't configured. */
  | { type: 'checkUpdate' }
  /** Turns keeping `adb reverse` in place for USB Android devices on or off. Honored only for a socket that proved the password or access token; answered by an `adbReverseState` to every client. */
  | { type: 'setAdbReverse'; enabled: boolean }
  /** Forgets every auto TLS passthrough record (issue #302); answered by an `autoPassthrough` to every client. */
  | { type: 'forgetAutoPassthrough' };
