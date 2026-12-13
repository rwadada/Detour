import Ajv, { type ErrorObject, type ValidateFunction } from 'ajv';
import { createFingerprint, type Fingerprint } from '../../domain/exchange/redaction';
import { compareExchanges } from './compareExchanges';
import { ControlApiError, ControlUnavailableError, type ControlApi } from './controlApi';
import { viewExchange, type ExchangePart, type ViewOptions } from './exchangeView';
import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT, searchExchanges, type SearchInput } from './searchExchanges';

/**
 * The tools `detour mcp` offers (stage 1 of the MCP design: read only). Each
 * one reads the running Detour through its control API and never changes it:
 * no replay, no rule edits, nothing sent anywhere.
 */

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    title: string;
    readOnlyHint: true;
    destructiveHint: false;
    idempotentHint: true;
    openWorldHint: false;
  };
}

/** A `tools/call` result. `structuredContent` is the data; `content` carries the same as JSON text for clients that only read text. */
export interface ToolResult {
  content: Array<{ type: 'text'; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export const DEFAULT_MAX_BODY_CHARS = 8000;
export const MAX_MAX_BODY_CHARS = 64000;
const DEFAULT_PARTS: ExchangePart[] = ['request', 'response', 'timing'];

const annotations = (title: string): ToolDefinition['annotations'] => ({
  title,
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
});

const idSchema = { type: 'string', minLength: 1, maxLength: 200 } as const;
const epochMs = { type: 'number', minimum: 0 } as const;

const TOOLS: ToolDefinition[] = [
  {
    name: 'status',
    title: 'Detour status',
    description:
      'Whether Detour is running and reachable, and the state of the session: version, ports, Intercept and Focus, ' +
      'whether --persist history is kept, and how many exchanges the live backlog holds (and since when). ' +
      'Call this first; if Detour is not reachable it says how the user can start it.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: annotations('Detour status'),
  },
  {
    name: 'search_exchanges',
    title: 'Search captured exchanges',
    description:
      'Lists captured HTTP exchanges, newest first, as summaries (no headers or bodies; use get_exchange for one in full). ' +
      '`query` takes the Detour dashboard filter language: whitespace-separated terms, ANDed, `-` negates one. ' +
      'Keys: url host method status type header reqheader resheader body reqbody resbody duration size process rule proto. ' +
      'Examples: `status:5xx`, `host:api.example.com -method:OPTIONS`, `duration:>1000`, `header:authorization`, ' +
      '`resbody:"error_code"`, `size:>1mb`. Text without a key matches the URL. Pass `nextCursor` back as `cursor` for older results. ' +
      'With redaction on (the default), terms match the exchange as redaction leaves it: a redacted value matches neither its value nor its `fp`, ' +
      'and a withheld, binary or gRPC body matches no body term.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', maxLength: 2000, description: 'Filter expression, as in the dashboard search box.' },
        since: { ...epochMs, description: 'Only exchanges started at or after this time (epoch ms).' },
        until: { ...epochMs, description: 'Only exchanges started at or before this time (epoch ms).' },
        source: {
          type: 'string',
          enum: ['auto', 'live', 'history'],
          description:
            'live: the in-memory backlog. history: the --persist database. auto (default): live, then history when kept.',
        },
        limit: { type: 'integer', minimum: 1, maximum: MAX_SEARCH_LIMIT, default: DEFAULT_SEARCH_LIMIT },
        cursor: { type: 'string', maxLength: 1000, description: '`nextCursor` from the previous page.' },
      },
      additionalProperties: false,
    },
    annotations: annotations('Search captured exchanges'),
  },
  {
    name: 'get_exchange',
    title: 'Read one exchange',
    description:
      'One captured exchange in full: request and response headers and bodies (decoded and decompressed; JSON pretty-printed), ' +
      'the timing breakdown (DNS / TCP / TLS / TTFB / transfer) and, if asked, the upstream TLS certificate. ' +
      'Credentials in headers, URL queries and the fields of JSON, form, multipart and event-stream bodies are replaced by ' +
      '[REDACTED len=N fp=XXXXXXXX] markers (equal fp means equal value). Text with no field names to redact by (plain ' +
      'text, HTML, XML, uploaded files) is left out: such a body comes back with withheld: true and no text, such a part ' +
      'or line as [WITHHELD len=N fp=XXXXXXXX]; only the person running detour mcp can show it, with --no-redact.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { ...idSchema, description: 'An exchange id from search_exchanges.' },
        parts: {
          type: 'array',
          items: { type: 'string', enum: ['request', 'response', 'timing', 'certificate'] },
          uniqueItems: true,
          description: 'Which parts to return (default: request, response, timing).',
        },
        maxBodyChars: { type: 'integer', minimum: 0, maximum: MAX_MAX_BODY_CHARS, default: DEFAULT_MAX_BODY_CHARS },
      },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: annotations('Read one exchange'),
  },
  {
    name: 'compare_exchanges',
    title: 'Compare two exchanges',
    description:
      'What differs between two exchanges (for example a request that worked and one that failed): method, path, query, ' +
      'headers, status, and the body (a JSON diff when both are JSON). Headers that change on every request (date, ' +
      'request ids, trace ids…) are ignored; add more with ignoreHeaders. Redacted values compare by fingerprint.',
    inputSchema: {
      type: 'object',
      properties: {
        baseId: { ...idSchema, description: 'The reference exchange (e.g. the one that worked).' },
        targetId: { ...idSchema, description: 'The exchange to compare against it.' },
        ignoreHeaders: { type: 'array', items: { type: 'string', maxLength: 200 }, maxItems: 100 },
      },
      required: ['baseId', 'targetId'],
      additionalProperties: false,
    },
    annotations: annotations('Compare two exchanges'),
  },
];

const ajv = new Ajv({ allErrors: true, strict: false, useDefaults: false });
const validators = new Map<string, ValidateFunction>(TOOLS.map((t) => [t.name, ajv.compile(t.inputSchema)]));

function describeErrors(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? []).map((e) => `${e.instancePath || '(arguments)'} ${e.message ?? 'is invalid'}`).join('; ');
}

const REDACTION_OFF_NOTICE =
  'Redaction is OFF (detour mcp was started with --no-redact): credentials below are shown as captured.';

export interface McpTools {
  definitions: readonly ToolDefinition[];
  /** Runs a tool; `undefined` for a name that isn't one of `definitions`. */
  call(name: string, args: unknown): Promise<ToolResult> | undefined;
}

export interface McpToolsOptions {
  api: ControlApi;
  /** Hide credentials in what the tools return (on unless the person started `detour mcp --no-redact`). */
  redact: boolean;
  /** One per process; tests pass a fixed one. */
  fingerprint?: Fingerprint;
}

function textResult(data: Record<string, unknown>, redact: boolean, isError = false): ToolResult {
  const json = JSON.stringify(data, null, 2);
  return {
    content: redact
      ? [{ type: 'text', text: json }]
      : [
          { type: 'text', text: REDACTION_OFF_NOTICE },
          { type: 'text', text: json },
        ],
    structuredContent: data,
    ...(isError ? { isError: true } : {}),
  };
}

function errorResult(message: string): ToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}

async function statusTool(api: ControlApi, redact: boolean): Promise<Record<string, unknown>> {
  const redaction = redact ? 'on' : 'off';
  let health;
  try {
    health = await api.health();
  } catch (err) {
    if (err instanceof ControlUnavailableError) return { connected: false, problem: err.message, redaction };
    throw err;
  }
  const warnings: string[] = [];
  if (!health.persist) {
    warnings.push(
      `No --persist history: only the newest ${health.backlog.capacity} exchanges are kept, and older ones are gone for good. ` +
        'Restart detour with --persist to keep them.',
    );
  }
  if (!health.intercept.enabled)
    warnings.push('Intercept is off: HTTPS traffic passes through without being decrypted.');
  if (health.focus.hosts.length > 0) {
    warnings.push(`Focus is on: only ${health.focus.hosts.join(', ')} is decrypted; other HTTPS hosts pass through.`);
  }
  if (!redact) warnings.push(REDACTION_OFF_NOTICE);
  return { connected: true, ...health, redaction, warnings };
}

export function createMcpTools(options: McpToolsOptions): McpTools {
  const view: ViewOptions = { redact: options.redact, fingerprint: options.fingerprint ?? createFingerprint() };
  const { api } = options;

  const handlers: Record<string, (args: Record<string, unknown>) => Promise<Record<string, unknown>>> = {
    status: () => statusTool(api, view.redact),
    search_exchanges: async (args) => ({ ...(await searchExchanges(api, args as SearchInput, view)) }),
    get_exchange: async (args) => {
      const { exchange, source } = await api.getExchange(args.id as string);
      return {
        ...viewExchange(
          exchange,
          source,
          {
            parts: (args.parts as ExchangePart[] | undefined) ?? DEFAULT_PARTS,
            maxBodyChars: (args.maxBodyChars as number | undefined) ?? DEFAULT_MAX_BODY_CHARS,
          },
          view,
        ),
      };
    },
    compare_exchanges: async (args) => {
      const [base, target] = await Promise.all([
        api.getExchange(args.baseId as string),
        api.getExchange(args.targetId as string),
      ]);
      return {
        ...compareExchanges(base.exchange, target.exchange, (args.ignoreHeaders as string[] | undefined) ?? [], view),
      };
    },
  };

  async function run(name: string, args: unknown): Promise<ToolResult> {
    const input = args ?? {};
    const validate = validators.get(name)!;
    if (!validate(input)) return errorResult(`Invalid arguments for ${name}: ${describeErrors(validate.errors)}`);
    try {
      return textResult(await handlers[name]!(input as Record<string, unknown>), view.redact);
    } catch (err) {
      if (err instanceof ControlUnavailableError || err instanceof ControlApiError) return errorResult(err.message);
      if (err instanceof Error && (err.name === 'InvalidCursorError' || err.name === 'UnredactedSearchError')) {
        return errorResult(err.message);
      }
      throw err;
    }
  }

  return {
    definitions: TOOLS,
    call: (name, args) => (validators.has(name) ? run(name, args) : undefined),
  };
}
