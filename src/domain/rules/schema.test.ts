import { describe, expect, it } from 'vitest';
import { validateRulesData } from './schema';

function baseRule(overrides: Record<string, unknown> = {}) {
  return {
    name: 'r1',
    match: { url: 'https://api.example.com/*' },
    action: { type: 'mock', status: 200 },
    ...overrides,
  };
}

describe('validateRulesData', () => {
  it('accepts a minimal valid rules file', () => {
    const result = validateRulesData({ rules: [baseRule()] });
    expect(result).toEqual({ valid: true, errors: [] });
  });

  it('accepts an empty rules array', () => {
    expect(validateRulesData({ rules: [] }).valid).toBe(true);
  });

  it('rejects a document missing the top-level `rules` array', () => {
    const result = validateRulesData({});
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('rejects a match block with neither url nor urlRegex', () => {
    const result = validateRulesData({ rules: [baseRule({ match: {} })] });
    expect(result.valid).toBe(false);
  });

  it('rejects an empty string match.method (would otherwise silently match every method)', () => {
    const result = validateRulesData({
      rules: [baseRule({ match: { url: 'https://api.example.com/*', method: '' } })],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects an empty string inside a match.method array', () => {
    const result = validateRulesData({
      rules: [baseRule({ match: { url: 'https://api.example.com/*', method: ['GET', ''] } })],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects an action whose type is not one of mock/route/rewrite/breakpoint', () => {
    const result = validateRulesData({ rules: [baseRule({ action: { type: 'bogus' } })] });
    expect(result.valid).toBe(false);
  });

  it('reports duplicate rule names as a semantic error', () => {
    const result = validateRulesData({ rules: [baseRule({ name: 'dup' }), baseRule({ name: 'dup' })] });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('duplicate rule name'))).toBe(true);
  });

  it('accepts a rewrite body.setFile on either side', () => {
    const result = validateRulesData({
      rules: [
        baseRule({
          action: {
            type: 'rewrite',
            request: { body: { setFile: 'req.json' } },
            response: { body: { setFile: 'fixtures/res.json' } },
          },
        }),
      ],
    });
    expect(result.errors).toEqual([]);
  });

  it('rejects an empty rewrite body.setFile', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'rewrite', response: { body: { setFile: '' } } } })],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects a rewrite body with both set and setFile', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'rewrite', response: { body: { set: 'x', setFile: 'x.json' } } } })],
    });
    expect(result.errors.some((e) => e.includes('action.response.body.set and action.response.body.setFile'))).toBe(
      true,
    );
  });

  it('accepts a mock bodyDir with a bodyDirPrefix', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'mock', bodyDir: 'fixtures/api', bodyDirPrefix: '/v1/' } })],
    });
    expect(result.errors).toEqual([]);
  });

  it('rejects bodyDir beside another body source, simulate or responses', () => {
    const result = validateRulesData({
      rules: [
        baseRule({ name: 'a', action: { type: 'mock', bodyDir: 'd', bodyFile: 'x.json' } }),
        baseRule({ name: 'b', action: { type: 'mock', bodyDir: 'd', simulate: 'close' } }),
        baseRule({ name: 'c', action: { type: 'mock', bodyDir: 'd', responses: [{ status: 200 }] } }),
      ],
    });
    expect(result.errors).toEqual([
      expect.stringContaining('action.bodyDir cannot be combined with action.bodyFile'),
      expect.stringContaining('action.bodyDir cannot be combined with action.simulate'),
      expect.stringContaining('action.bodyDir cannot be combined with action.responses'),
    ]);
  });

  it('rejects a bodyDirPrefix without bodyDir, or one not starting with "/"', () => {
    expect(
      validateRulesData({ rules: [baseRule({ action: { type: 'mock', bodyDirPrefix: '/v1/' } })] }).errors,
    ).toEqual([expect.stringContaining('bodyDirPrefix is only used with action.bodyDir')]);
    expect(
      validateRulesData({ rules: [baseRule({ action: { type: 'mock', bodyDir: 'd', bodyDirPrefix: 'v1' } })] }).valid,
    ).toBe(false);
  });

  it('rejects bodyDir inside a responses step', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'mock', responses: [{ bodyDir: 'd' }] } })],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects a mock action with both body and bodyFile set', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'mock', body: { a: 1 }, bodyFile: 'x.json' } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('body and action.bodyFile'))).toBe(true);
  });

  it('rejects a mock action combining simulate with body', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'mock', simulate: 'close', body: 'x' } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('action.simulate cannot be combined'))).toBe(true);
  });

  it('accepts a mock action with a valid responses sequence', () => {
    const result = validateRulesData({
      rules: [
        baseRule({
          action: { type: 'mock', status: 200, responses: [{ body: { items: ['A'] } }, { status: 404 }] },
        }),
      ],
    });
    expect(result).toEqual({ valid: true, errors: [] });
  });

  it('rejects an empty responses array (schema-level, minItems: 1)', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'mock', responses: [] } })],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects a responses step with both body and bodyFile set', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'mock', responses: [{ body: { a: 1 }, bodyFile: 'x.json' }] } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('action.responses[0].body and action.responses[0].bodyFile'))).toBe(
      true,
    );
  });

  it('rejects a responses step combining simulate with body', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'mock', responses: [{ simulate: 'close', body: 'x' }] } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('action.responses[0].simulate cannot be combined'))).toBe(true);
  });

  it('rejects a responses step with an unknown field', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'mock', responses: [{ type: 'mock', status: 200 }] } })],
    });
    expect(result.valid).toBe(false);
  });

  it('accepts a route action', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'route', host: 'staging.example.com', port: 443 } })],
    });
    expect(result.valid).toBe(true);
  });

  it('accepts a route action whose host is a bare hostname with no port field set', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'route', host: 'staging.example.com' } })],
    });
    expect(result.valid).toBe(true);
  });

  it('rejects a route action whose host has a port folded into it, rather than using action.port', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'route', host: 'localhost:18101' } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('looks like it includes a port'))).toBe(true);
  });

  it.each([
    ['[::1]:8080', 'a port folded into a bracketed IPv6 literal'],
    [
      '[::1]',
      'a bracketed IPv6 literal with no port folded in — computeRouteTarget never unwraps it for the outbound connection',
    ],
    ['[::1', 'malformed — missing its closing bracket'],
    ['::1]', 'malformed — missing its opening bracket'],
  ])('rejects a route action host of %j (%s)', (host) => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'route', host, port: 8080 } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('must be a bare host without brackets'))).toBe(true);
  });

  it('does not mistake an IPv6 literal host for host:port', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'route', host: '::1', port: 8080 } })],
    });
    expect(result.valid).toBe(true);
  });

  it('accepts a rewrite action touching request and response', () => {
    const result = validateRulesData({
      rules: [
        baseRule({
          action: {
            type: 'rewrite',
            request: { headers: { set: { 'X-Detour': '1' } } },
            response: { status: 201, body: { merge: { ok: true } } },
          },
        }),
      ],
    });
    expect(result.valid).toBe(true);
  });

  it('accepts a rewrite action with a request.path rewrite', () => {
    const result = validateRulesData({
      rules: [
        baseRule({
          action: {
            type: 'rewrite',
            request: { path: { replace: [{ find: '/users/(\\d+)', replacement: '/people/$1', regex: true }] } },
          },
        }),
      ],
    });
    expect(result.valid).toBe(true);
  });

  it('rejects a request.path rewrite with unknown extra properties', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'rewrite', request: { path: { set: '/x', bogus: true } } } })],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects a request.path.set containing a query string, naming the field', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'rewrite', request: { path: { set: '/x?y=1' } } } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('action.request.path.set') && e.includes('must not contain'))).toBe(
      true,
    );
  });

  it('rejects a request.path.set containing a fragment', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'rewrite', request: { path: { set: '/x#frag' } } } })],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects a request.path.set not starting with "/"', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'rewrite', request: { path: { set: 'people/1' } } } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('action.request.path.set') && e.includes('must start with'))).toBe(
      true,
    );
  });

  it('accepts a request.path.set that starts with "/"', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'rewrite', request: { path: { set: '/people/1' } } } })],
    });
    expect(result.valid).toBe(true);
  });

  it('rejects a replace step whose flags contain an invalid character', () => {
    const result = validateRulesData({
      rules: [
        baseRule({
          action: {
            type: 'rewrite',
            request: { path: { replace: [{ find: 'a', replacement: 'b', regex: true, flags: 'q' }] } },
          },
        }),
      ],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects a replace step whose flags are a valid charset but an invalid combination', () => {
    const result = validateRulesData({
      rules: [
        baseRule({
          action: {
            type: 'rewrite',
            request: { body: { replace: [{ find: 'a', replacement: 'b', regex: true, flags: 'gg' }] } },
          },
        }),
      ],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('action.request.body.replace[0]'))).toBe(true);
  });

  it('rejects an invalid regex source in a request.path.replace step', () => {
    const result = validateRulesData({
      rules: [
        baseRule({
          action: {
            type: 'rewrite',
            request: { path: { replace: [{ find: '(unterminated', replacement: 'b', regex: true }] } },
          },
        }),
      ],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('action.request.path.replace[0]'))).toBe(true);
  });

  it('accepts a script action', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'script', path: './rules.script.js' } })],
    });
    expect(result.valid).toBe(true);
  });

  it('rejects a script action missing path', () => {
    const result = validateRulesData({ rules: [baseRule({ action: { type: 'script' } })] });
    expect(result.valid).toBe(false);
  });

  it('rejects a script action with an empty path', () => {
    const result = validateRulesData({ rules: [baseRule({ action: { type: 'script', path: '' } })] });
    expect(result.valid).toBe(false);
  });

  it('rejects a script action with unknown extra properties', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'script', path: './x.js', bogus: true } })],
    });
    expect(result.valid).toBe(false);
  });

  it('accepts a breakpoint action with only one phase enabled', () => {
    const result = validateRulesData({ rules: [baseRule({ action: { type: 'breakpoint', response: false } })] });
    expect(result.valid).toBe(true);
  });

  it('rejects a breakpoint action with both phases disabled', () => {
    const result = validateRulesData({
      rules: [baseRule({ action: { type: 'breakpoint', request: false, response: false } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('never pause anything'))).toBe(true);
  });

  it('rejects an invalid urlRegex pattern', () => {
    const result = validateRulesData({ rules: [baseRule({ match: { urlRegex: '(unterminated' } })] });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('invalid urlRegex/urlRegexFlags'))).toBe(true);
  });

  it('rejects an invalid urlRegexFlags value', () => {
    const result = validateRulesData({
      rules: [baseRule({ match: { urlRegex: '.*', urlRegexFlags: 'q' } })],
    });
    expect(result.valid).toBe(false);
  });

  it('rejects urlRegexFlags with a duplicated flag (schema allows it, RegExp does not)', () => {
    const result = validateRulesData({
      rules: [baseRule({ match: { urlRegex: '.*', urlRegexFlags: 'ii' } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('invalid urlRegex/urlRegexFlags'))).toBe(true);
  });

  it('accepts a valid urlRegex with valid flags', () => {
    const result = validateRulesData({
      rules: [baseRule({ match: { urlRegex: '^/api/.*$', urlRegexFlags: 'i' } })],
    });
    expect(result.valid).toBe(true);
  });

  it('rejects urlRegexFlags set alongside url instead of urlRegex (flags would be silently ignored)', () => {
    const result = validateRulesData({
      rules: [baseRule({ match: { url: 'https://api.example.com/*', urlRegexFlags: 'i' } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('urlRegexFlags is set without match.urlRegex'))).toBe(true);
  });

  it('collects every validation error rather than stopping at the first', () => {
    const result = validateRulesData({
      rules: [baseRule({ name: 'dup' }), baseRule({ name: 'dup', action: { type: 'bogus' } })],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(1);
  });
});
