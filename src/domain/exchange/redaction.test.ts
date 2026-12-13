import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createFingerprint,
  isSensitiveFieldName,
  isSensitiveHeaderName,
  redactBody,
  redactedMarker,
  redactHeaders,
  redactHeaderValues,
  redactQuery,
} from './redaction';

const fp = createFingerprint(new Uint8Array(32).fill(7));
const marker = (value: string) => redactedMarker(value, fp);

describe('redactHeaders (the --dump behavior, unchanged)', () => {
  it('redacts a known sensitive header case-insensitively', () => {
    expect(redactHeaders({ Authorization: 'Bearer secret' })).toEqual({ Authorization: '[REDACTED]' });
    expect(redactHeaders({ 'set-cookie': ['a=1', 'b=2'] })).toEqual({ 'set-cookie': '[REDACTED]' });
  });

  it('leaves non-sensitive headers untouched, including ones only the wider rules would catch', () => {
    expect(redactHeaders({ 'content-type': 'application/json' })).toEqual({ 'content-type': 'application/json' });
    expect(redactHeaders({ 'x-csrf-token': 'abc' })).toEqual({ 'x-csrf-token': 'abc' });
  });

  it('does not mutate the input', () => {
    const headers = { authorization: 'secret' };
    redactHeaders(headers);
    expect(headers.authorization).toBe('secret');
  });
});

describe('createFingerprint / redactedMarker', () => {
  it('is 8 hex digits, equal for equal values and different for different ones', () => {
    expect(fp('abc')).toMatch(/^[0-9a-f]{8}$/);
    expect(fp('abc')).toBe(fp('abc'));
    expect(fp('abc')).not.toBe(fp('abd'));
  });

  it('depends on the key, so a fingerprint means nothing outside the process that made it', () => {
    expect(createFingerprint(new Uint8Array(32).fill(8))('abc')).not.toBe(fp('abc'));
    // The default key is random per instance.
    expect(createFingerprint()('abc')).not.toBe(createFingerprint()('abc'));
  });

  it('is the HMAC-SHA256 of the value, so it can be reproduced given the key', () => {
    const expected = createHmac('sha256', Buffer.alloc(32, 7)).update('abc', 'utf8').digest('hex').slice(0, 8);
    expect(fp('abc')).toBe(expected);
  });

  it('marks the length and fingerprint, never the value', () => {
    expect(marker('s3cr3t')).toBe(`[REDACTED len=6 fp=${fp('s3cr3t')}]`);
    expect(marker('s3cr3t')).not.toContain('s3cr3t');
  });
});

describe('isSensitiveHeaderName', () => {
  it('covers the dump list and names that mention a token, secret, session, API key or signature', () => {
    for (const name of [
      'Authorization',
      'proxy-authorization',
      'cookie',
      'set-cookie',
      'x-api-key',
      'X-Auth-Token',
      'x-csrf-token',
      'x-goog-api-key',
      'x-apikey',
      'x-client-secret',
      'x-session-id',
      'x-hub-signature-256',
      'Ocp-Apim-Subscription-Key',
      'x-functions-key',
      'x-access-key',
      'x-auth',
      'x-jwt-assertion',
    ]) {
      expect(isSensitiveHeaderName(name), name).toBe(true);
    }
  });

  it('leaves ordinary headers alone', () => {
    for (const name of ['content-type', 'accept', 'user-agent', 'x-request-id', 'etag', 'location', 'x-author']) {
      expect(isSensitiveHeaderName(name), name).toBe(false);
    }
  });
});

describe('isSensitiveFieldName', () => {
  it('catches credentials however the name is written', () => {
    for (const name of [
      'password',
      'newPassword',
      'access_token',
      'refreshToken',
      'id-token',
      'client_secret',
      'apiKey',
      'api_key',
      'X-Amz-Signature',
      'sig',
      'otp',
      'pin',
      'card_number',
      'cardNumber',
      'card',
      'cvv',
      'sessionId',
      'jsessionid',
      'PHPSESSID',
      'sid',
      'jwt',
      'code_verifier',
      'client_assertion',
    ]) {
      expect(isSensitiveFieldName(name, 'json'), name).toBe(true);
    }
  });

  it('does not catch harmless names that merely contain a short word', () => {
    for (const name of [
      'shipping',
      'possession',
      'discard',
      'spinner',
      'inside',
      'token_type',
      'tokenType',
      'id',
      'user',
    ]) {
      expect(isSensitiveFieldName(name, 'json'), name).toBe(false);
    }
  });

  it('treats code, key and auth as secrets in a URL or form, but not in JSON', () => {
    for (const name of ['code', 'key', 'auth', 'Code']) {
      expect(isSensitiveFieldName(name, 'param'), name).toBe(true);
      expect(isSensitiveFieldName(name, 'json'), name).toBe(false);
    }
    expect(isSensitiveFieldName('errorCode', 'param')).toBe(false);
  });
});

describe('redactHeaderValues', () => {
  it('keeps the auth scheme and fingerprints the credentials', () => {
    expect(redactHeaderValues({ authorization: 'Bearer eyJhbGci.payload.sig' }, fp)).toEqual({
      authorization: `Bearer ${marker('eyJhbGci.payload.sig')}`,
    });
    expect(redactHeaderValues({ 'Proxy-Authorization': 'Basic dXNlcjpwYXNz' }, fp)).toEqual({
      'Proxy-Authorization': `Basic ${marker('dXNlcjpwYXNz')}`,
    });
    // No scheme: the whole value is the secret.
    expect(redactHeaderValues({ authorization: 'rawtoken' }, fp)).toEqual({ authorization: marker('rawtoken') });
  });

  it('keeps cookie names and Set-Cookie attributes, and redacts only the values', () => {
    expect(redactHeaderValues({ cookie: 'sid=abc; theme=dark' }, fp)).toEqual({
      cookie: `sid=${marker('abc')}; theme=${marker('dark')}`,
    });
    expect(
      redactHeaderValues({ 'set-cookie': ['sid=abc; Path=/; HttpOnly; Secure', 'lang=ja; Max-Age=60'] }, fp),
    ).toEqual({
      'set-cookie': [`sid=${marker('abc')}; Path=/; HttpOnly; Secure`, `lang=${marker('ja')}; Max-Age=60`],
    });
    expect(redactHeaderValues({ 'set-cookie': 'flag' }, fp)).toEqual({ 'set-cookie': marker('flag') });
    expect(redactHeaderValues({ cookie: 'loose' }, fp)).toEqual({ cookie: marker('loose') });
  });

  it('fingerprints the whole value of other sensitive headers, each entry of a list on its own', () => {
    expect(redactHeaderValues({ 'x-csrf-token': ['a', 'b'] }, fp)).toEqual({
      'x-csrf-token': [marker('a'), marker('b')],
    });
  });

  it('lets two requests be compared without showing either token', () => {
    const first = redactHeaderValues({ authorization: 'Bearer old' }, fp);
    const second = redactHeaderValues({ authorization: 'Bearer new' }, fp);
    const again = redactHeaderValues({ authorization: 'Bearer old' }, fp);
    expect(first).not.toEqual(second);
    expect(first).toEqual(again);
  });

  it('leaves other headers, and undefined values, as they were and does not mutate the input', () => {
    const headers = { 'content-type': 'application/json', authorization: 'Bearer x', 'x-empty': undefined };
    expect(redactHeaderValues(headers, fp)).toEqual({
      'content-type': 'application/json',
      authorization: `Bearer ${marker('x')}`,
      'x-empty': undefined,
    });
    expect(headers.authorization).toBe('Bearer x');
  });
});

describe('redactQuery', () => {
  it('redacts sensitive parameter values and leaves every other byte alone', () => {
    expect(redactQuery('https://api.test/cb?code=abc&state=x%20y&access_token=t0k', fp)).toBe(
      `https://api.test/cb?code=${marker('abc')}&state=x%20y&access_token=${marker('t0k')}`,
    );
  });

  it('fingerprints the decoded value and matches percent-encoded keys', () => {
    expect(redactQuery('/x?api%5Fkey=a%2Bb', fp)).toBe(`/x?api%5Fkey=${marker('a+b')}`);
    expect(redactQuery('/x?password=a+b', fp)).toBe(`/x?password=${marker('a b')}`);
    // Not valid percent-encoding: fingerprinted as written.
    expect(redactQuery('/x?token=%E0%A4%A', fp)).toBe(`/x?token=${marker('%E0%A4%A')}`);
  });

  it('keeps a URL with no query, parameters without a value, and the fragment unchanged', () => {
    expect(redactQuery('https://api.test/users/7', fp)).toBe('https://api.test/users/7');
    expect(redactQuery('/x?token&page=2#token=frag', fp)).toBe('/x?token&page=2#token=frag');
    expect(redactQuery('/x?key=k#top', fp)).toBe(`/x?key=${marker('k')}#top`);
  });
});

describe('redactBody', () => {
  it('redacts sensitive JSON fields at any depth and keeps the structure and other values', () => {
    const body = JSON.stringify({
      user: { name: 'ann', password: 'hunter2' },
      grants: [{ refresh_token: 'r1', expires_in: 3600 }],
      token_type: 'Bearer',
      error: { code: 'INVALID_GRANT' },
    });
    expect(JSON.parse(redactBody(body, 'application/json; charset=utf-8', fp))).toEqual({
      user: { name: 'ann', password: marker('hunter2') },
      grants: [{ refresh_token: marker('r1'), expires_in: 3600 }],
      token_type: 'Bearer',
      error: { code: 'INVALID_GRANT' },
    });
  });

  it('redacts everything under a sensitive key, numbers included, but not null or booleans', () => {
    const body = JSON.stringify({ card: { number: 4111111111111111, cvc: '123', saved: true, nickname: null } });
    expect(JSON.parse(redactBody(body, 'application/vnd.api+json', fp))).toEqual({
      card: { number: marker('4111111111111111'), cvc: marker('123'), saved: true, nickname: null },
    });
  });

  it('returns a JSON body with nothing to redact exactly as it was', () => {
    const body = '{\n  "id": 12345678901234567890,\n  "ok": true\n}';
    expect(redactBody(body, 'application/json', fp)).toBe(body);
  });

  it('sniffs JSON when there is no content type, and leaves non-JSON text alone', () => {
    expect(JSON.parse(redactBody('[{"otp":"9999"}]', undefined, fp))).toEqual([{ otp: marker('9999') }]);
    expect(redactBody('{"note": oops', 'application/json', fp)).toBe('{"note": oops');
    expect(redactBody('password=x', undefined, fp)).toBe('password=x');
  });

  it('redacts a form body by the URL query rules', () => {
    expect(
      redactBody('grant_type=authorization_code&code=c0de&client_secret=s', 'application/x-www-form-urlencoded', fp),
    ).toBe(`grant_type=authorization_code&code=${marker('c0de')}&client_secret=${marker('s')}`);
  });

  it('keeps a __proto__ field as an ordinary field', () => {
    const body = '{"password":"x","__proto__":{"role":"admin"}}';
    expect(redactBody(body, 'application/json', fp)).toBe(
      `{"password":${JSON.stringify(marker('x'))},"__proto__":{"role":"admin"}}`,
    );
  });

  it('parses a JSON body that starts with a byte order mark', () => {
    expect(JSON.parse(redactBody('\uFEFF{"token":"t"}', 'application/json', fp))).toEqual({ token: marker('t') });
  });

  it('still redacts what it can find in JSON that does not parse, such as a body cut off by the capture cap', () => {
    const truncated =
      '{"items":[{"id":1,"access_token":"eyJ\\u0041bc","expires_in":60},{"id":2,"refresh_token":"r-cut-of';
    expect(redactBody(truncated, 'application/json', fp)).toBe(
      `{"items":[{"id":1,"access_token":${JSON.stringify(marker('eyJAbc'))},"expires_in":60},` +
        `{"id":2,"refresh_token":${JSON.stringify(marker('r-cut-of'))}`,
    );
    expect(redactBody('{"pin": 1234, "note": "ok"', 'application/json', fp)).toBe(
      `{"pin": ${JSON.stringify(marker('1234'))}, "note": "ok"`,
    );
  });

  it('redacts a PKCE token request by the form rules', () => {
    expect(
      redactBody('code=c&code_verifier=v&grant_type=authorization_code', 'application/x-www-form-urlencoded', fp),
    ).toBe(`code=${marker('c')}&code_verifier=${marker('v')}&grant_type=authorization_code`);
  });

  it('leaves other content types alone', () => {
    expect(redactBody('password=x', 'text/plain', fp)).toBe('password=x');
    expect(redactBody('{"password":"x"}', 'text/html', fp)).toBe('{"password":"x"}');
  });
});
