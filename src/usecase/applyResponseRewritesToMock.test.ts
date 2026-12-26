import { describe, expect, it } from 'vitest';
import type { MockResponse } from '../domain/rules/mockResponse';
import type { Rule, RewriteAction } from '../domain/rules/types';
import { applyResponseRewritesToMock } from './applyResponseRewritesToMock';

function mockResponse(overrides: Partial<MockResponse> = {}): MockResponse {
  return { status: 200, headers: {}, body: Buffer.from('original'), ...overrides };
}

function rewriteRule(name: string, response: RewriteAction['response']): Rule {
  return { name, match: { url: '*' }, action: { type: 'rewrite', response } };
}

describe('applyResponseRewritesToMock', () => {
  it("replaces the mock body with the selected rule's setFile bytes, read through the given callback", () => {
    const mock = mockResponse({ headers: { 'Content-Length': '8' } });
    const rule = rewriteRule('from-file', { body: { setFile: 'a.json' } });
    const asked: string[] = [];
    applyResponseRewritesToMock(mock, [rule], (r) => {
      asked.push(r.name);
      return Buffer.from('{"from":"file"}');
    });
    expect(asked).toEqual(['from-file']);
    expect(mock.body.toString('utf8')).toBe('{"from":"file"}');
    expect(mock.headers['Content-Length']).toBeUndefined();
  });

  it('leaves the mock body (and its Content-Length) alone when the setFile could not be read', () => {
    const mock = mockResponse({ headers: { 'Content-Length': '8' } });
    applyResponseRewritesToMock(mock, [rewriteRule('from-file', { body: { setFile: 'missing.json' } })], () => null);
    expect(mock.body.toString('utf8')).toBe('original');
    expect(mock.headers['Content-Length']).toBe('8');
  });

  it('applies a matching rewrite rule to a mock response — the PR #150 bug: a mock never streams through onResponseHeaders/onResponse, so without this a matching rewrite silently never took effect', () => {
    const mock = mockResponse();
    const rule = rewriteRule('add-header', { headers: { set: { 'x-rewritten': 'yes' } } });
    applyResponseRewritesToMock(mock, [rule]);
    expect(mock.headers['x-rewritten']).toBe('yes');
  });

  it('overrides the mock status when a rewrite sets one', () => {
    const mock = mockResponse({ status: 200 });
    applyResponseRewritesToMock(mock, [rewriteRule('r', { status: 201 })]);
    expect(mock.status).toBe(201);
  });

  it('clears a stale statusMessage when a rewrite overrides the status, rather than pairing the old reason phrase with the new code', () => {
    const mock = mockResponse({ status: 403, statusMessage: 'Forbidden' });
    applyResponseRewritesToMock(mock, [rewriteRule('r', { status: 200 })]);
    expect(mock.status).toBe(200);
    expect(mock.statusMessage).toBeUndefined();
  });

  it('stacks every matching header rewrite, unlike body which only takes the last', () => {
    const mock = mockResponse();
    applyResponseRewritesToMock(mock, [
      rewriteRule('r1', { headers: { set: { 'x-a': '1' } } }),
      rewriteRule('r2', { headers: { set: { 'x-b': '2' } } }),
    ]);
    expect(mock.headers['x-a']).toBe('1');
    expect(mock.headers['x-b']).toBe('2');
  });

  it('applies only the LAST matching body rewrite and drops a now-stale content-length', () => {
    const mock = mockResponse({ body: Buffer.from('original'), headers: { 'content-length': '8' } });
    applyResponseRewritesToMock(mock, [
      rewriteRule('first', { body: { set: 'first-replacement' } }),
      rewriteRule('second', { body: { set: 'second-replacement' } }),
    ]);
    expect(mock.body.toString('utf8')).toBe('second-replacement');
    expect(mock.headers['content-length']).toBeUndefined();
  });

  it('leaves the mock untouched when nothing matches', () => {
    const mock = mockResponse({ status: 200, body: Buffer.from('x') });
    const routeRule: Rule = { name: 'r', match: { url: '*' }, action: { type: 'route', host: 'example.com' } };
    applyResponseRewritesToMock(mock, [routeRule]);
    expect(mock.status).toBe(200);
    expect(mock.body.toString('utf8')).toBe('x');
  });

  it('leaves content-length alone when no body rewrite applies, even with a header rewrite present', () => {
    const mock = mockResponse({ headers: { 'content-length': '8' } });
    applyResponseRewritesToMock(mock, [rewriteRule('r', { headers: { set: { 'x-a': '1' } } })]);
    expect(mock.headers['content-length']).toBe('8');
  });
});
