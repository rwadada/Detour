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
  withheldMarker,
} from './redaction';

const fp = createFingerprint(new Uint8Array(32).fill(7));
const marker = (value: string) => redactedMarker(value, fp);
const withheld = (value: string) => withheldMarker(value, fp);
/** `redactBody`'s text, failing the test when it withholds the body. */
function bodyText(text: string, contentType: string | undefined): string {
  const result = redactBody(text, contentType, fp);
  if (!('text' in result)) throw new Error(`withheld: ${text}`);
  return result.text;
}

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
    expect(JSON.parse(bodyText(body, 'application/json; charset=utf-8'))).toEqual({
      user: { name: 'ann', password: marker('hunter2') },
      grants: [{ refresh_token: marker('r1'), expires_in: 3600 }],
      token_type: 'Bearer',
      error: { code: 'INVALID_GRANT' },
    });
  });

  it('redacts everything under a sensitive key, numbers included, but not null or booleans', () => {
    const body = JSON.stringify({ card: { number: 4111111111111111, cvc: '123', saved: true, nickname: null } });
    expect(JSON.parse(bodyText(body, 'application/vnd.api+json'))).toEqual({
      card: { number: marker('4111111111111111'), cvc: marker('123'), saved: true, nickname: null },
    });
  });

  it('returns a JSON body with nothing to redact exactly as it was', () => {
    const body = '{\n  "id": 12345678901234567890,\n  "ok": true\n}';
    expect(bodyText(body, 'application/json')).toBe(body);
  });

  it('sniffs JSON when there is no content type, and withholds text that is not JSON', () => {
    expect(JSON.parse(bodyText('[{"otp":"9999"}]', undefined))).toEqual([{ otp: marker('9999') }]);
    expect(redactBody('{"note": oops', 'application/json', fp)).toEqual({ withheld: true });
    expect(redactBody('password=x', undefined, fp)).toEqual({ withheld: true });
  });

  it('redacts a form body by the URL query rules', () => {
    expect(
      bodyText('grant_type=authorization_code&code=c0de&client_secret=s', 'application/x-www-form-urlencoded'),
    ).toBe(`grant_type=authorization_code&code=${marker('c0de')}&client_secret=${marker('s')}`);
  });

  it('keeps a __proto__ field as an ordinary field', () => {
    const body = '{"password":"x","__proto__":{"role":"admin"}}';
    expect(bodyText(body, 'application/json')).toBe(
      `{"password":${JSON.stringify(marker('x'))},"__proto__":{"role":"admin"}}`,
    );
  });

  it('parses a JSON body that starts with a byte order mark', () => {
    expect(JSON.parse(bodyText('\uFEFF{"token":"t"}', 'application/json'))).toEqual({ token: marker('t') });
  });

  it('still redacts what it can find in JSON that does not parse, such as a body cut off by the capture cap', () => {
    const truncated =
      '{"items":[{"id":1,"access_token":"eyJ\\u0041bc","expires_in":60},{"id":2,"refresh_token":"r-cut-of';
    expect(bodyText(truncated, 'application/json')).toBe(
      `{"items":[{"id":1,"access_token":${JSON.stringify(marker('eyJAbc'))},"expires_in":60},` +
        `{"id":2,"refresh_token":${JSON.stringify(marker('r-cut-of'))}`,
    );
    expect(bodyText('{"pin": 1234, "note": "ok"', 'application/json')).toBe(
      `{"pin": ${JSON.stringify(marker('1234'))}, "note": "ok"`,
    );
  });

  it('redacts a PKCE token request by the form rules', () => {
    expect(bodyText('code=c&code_verifier=v&grant_type=authorization_code', 'application/x-www-form-urlencoded')).toBe(
      `code=${marker('c')}&code_verifier=${marker('v')}&grant_type=authorization_code`,
    );
  });

  it('withholds text with no field names to go by, whatever its type', () => {
    for (const type of ['text/plain', 'text/html', 'application/xml', 'application/yaml', undefined]) {
      expect(redactBody('password=x', type, fp)).toEqual({ withheld: true });
    }
    expect(redactBody('<a><password>x</password></a>', 'application/soap+xml', fp)).toEqual({ withheld: true });
  });

  it('withholds text sent as JSON that is not an object or array, and keeps a JSON scalar', () => {
    expect(redactBody('<html>Invalid token: abc</html>', 'application/json', fp)).toEqual({ withheld: true });
    expect(bodyText('"just a string"', 'application/json')).toBe('"just a string"');
  });

  it('reads JSON sent under another type by the JSON rules, and keeps an empty body', () => {
    expect(JSON.parse(bodyText('{"password":"x"}', 'text/plain'))).toEqual({ password: marker('x') });
    expect(redactBody('{"password": x', 'text/html', fp)).toEqual({ withheld: true });
    expect(bodyText('  ', 'text/html')).toBe('  ');
  });
});

describe('redactBody on JSON that does not parse', () => {
  it('redacts everything under a sensitive name at any depth, as the parsed path does', () => {
    const truncated = '{"user":"ann","credentials":{"login":"ann","pass":"hunter2","ids":[1,2]},"meta":{"pin":"12';
    expect(bodyText(truncated, 'application/json')).toBe(
      `{"user":"ann","credentials":{"login":${JSON.stringify(marker('ann'))},"pass":${JSON.stringify(marker('hunter2'))},` +
        `"ids":[${JSON.stringify(marker('1'))},${JSON.stringify(marker('2'))}]},"meta":{"pin":${JSON.stringify(marker('12'))}`,
    );
  });

  it('redacts each line of newline-delimited JSON', () => {
    const ndjson = '{"event":"login","token":"a"}\n{"event":"refresh","token":"b"}\n';
    expect(bodyText(ndjson, undefined)).toBe(
      `{"event":"login","token":${JSON.stringify(marker('a'))}}\n{"event":"refresh","token":${JSON.stringify(marker('b'))}}\n`,
    );
  });

  it('keeps literals, copes with a string cut off after a backslash, and reads escaped line breaks', () => {
    expect(bodyText('{"password": true, "secret": null, "pin": 12', 'application/json')).toBe(
      `{"password": true, "secret": null, "pin": ${JSON.stringify(marker('12'))}`,
    );
    expect(bodyText('{"token":"ab\\', 'application/json')).toMatch(/^\{"token":"\[REDACTED len=\d+ fp=[0-9a-f]{8}\]"$/);
    expect(bodyText('{"note":"a \\"quoted\\" ], token", "ok": 1, "token": "x\\\ny', 'application/json')).toBe(
      `{"note":"a \\"quoted\\" ], token", "ok": 1, "token": ${JSON.stringify(marker('x\\\ny'))}`,
    );
    expect(bodyText('[1, tr', 'application/json')).toBe('[1, tr');
  });

  it('withholds text that only looks like JSON at the start', () => {
    for (const text of [
      '[INFO] Authorization: Bearer abc',
      '{name} said hi',
      '{password: hunter2}',
      '{"a":1}]',
      '{"a" "b"}',
      '[1,,2]',
      '{"a":1,}',
      '[1 2]',
      '{"a":tru}',
      ': x',
    ]) {
      expect(redactBody(text, 'application/json', fp), text).toEqual({ withheld: true });
    }
    expect(bodyText('[]\n{}\n"s"\n', undefined)).toBe('[]\n{}\n"s"\n');
  });
});

describe('redactBody on multipart', () => {
  const type = 'multipart/form-data; boundary=XyZ';
  const part = (headers: string, body: string) => `--XyZ\r\n${headers}\r\n\r\n${body}\r\n`;
  const field = (name: string, value: string) => part(`Content-Disposition: form-data; name="${name}"`, value);

  it('redacts fields with sensitive names, keeps the others, and keeps every delimiter and header', () => {
    const body = `${field('username', 'ann')}${field('access_token', 'hunter2')}${field('client_secret', 's3')}--XyZ--\r\n`;
    expect(bodyText(body, type)).toBe(
      `${field('username', 'ann')}${field('access_token', marker('hunter2'))}${field('client_secret', marker('s3'))}--XyZ--\r\n`,
    );
  });

  it('withholds a field that starts like JSON but is not', () => {
    expect(bodyText(`${field('note', '[INFO] Bearer abc')}--XyZ--`, type)).toBe(
      `${field('note', withheld('[INFO] Bearer abc'))}--XyZ--`,
    );
  });

  it('applies the form rules to names, so code and key are secrets', () => {
    expect(bodyText(`${field('code', 'c0de')}${field('key', 'k')}--XyZ--`, type)).toBe(
      `${field('code', marker('c0de'))}${field('key', marker('k'))}--XyZ--`,
    );
  });

  it('redacts JSON in a field, and redacts JSON or form parts by their own type', () => {
    const json = part(
      'Content-Disposition: form-data; name="meta"\r\nContent-Type: application/json',
      '{"token":"t","n":1}',
    );
    const form = part('Content-Type: application/x-www-form-urlencoded', 'a=1&password=p');
    const body = `${field('metadata', '{"apiKey":"k"}')}${json}${form}--XyZ--`;
    const redactedForm = `a=1&password=${marker('p')}`;
    expect(bodyText(body, type)).toBe(
      `${field('metadata', JSON.stringify({ apiKey: marker('k') }))}` +
        `${part('Content-Disposition: form-data; name="meta"\r\nContent-Type: application/json', JSON.stringify({ token: marker('t'), n: 1 }))}` +
        `${part('Content-Type: application/x-www-form-urlencoded', redactedForm)}--XyZ--`,
    );
  });

  it('withholds uploaded files and parts of other types, but keeps a text/plain field', () => {
    const file = part(
      'Content-Disposition: form-data; name="doc"; filename=".env"\r\nContent-Type: text/plain',
      'API_KEY=abc',
    );
    const xml = part('Content-Type: application/xml', '<pw>x</pw>');
    const plainField = part(
      'Content-Disposition: form-data; name="note"\r\nContent-Type: text/plain; charset=utf-8',
      'hi',
    );
    const starDisposition = `Content-Disposition: form-data; name="f"; filename*=UTF-8''a.txt`;
    const star = part(starDisposition, 'secret');
    expect(bodyText(`${file}${xml}${plainField}${star}--XyZ--`, type)).toBe(
      `${part('Content-Disposition: form-data; name="doc"; filename=".env"\r\nContent-Type: text/plain', withheld('API_KEY=abc'))}` +
        `${part('Content-Type: application/xml', withheld('<pw>x</pw>'))}${plainField}` +
        `${part(starDisposition, withheld('secret'))}--XyZ--`,
    );
  });

  it('redacts sensitive part headers and a nested multipart body', () => {
    const inner = `--in\r\nContent-Disposition: form-data; name="token"\r\n\r\nt\r\n--in--`;
    const nested = part('Content-Type: multipart/mixed; boundary="in"\r\nX-Api-Key: k', inner);
    expect(bodyText(`${nested}--XyZ--`, type)).toBe(
      `${part(
        `Content-Type: multipart/mixed; boundary="in"\r\nX-Api-Key: ${marker('k')}`,
        `--in\r\nContent-Disposition: form-data; name="token"\r\n\r\n${marker('t')}\r\n--in--`,
      )}--XyZ--`,
    );
  });

  it('withholds a non-empty preamble and epilogue, and keeps empty ones', () => {
    expect(bodyText(`preamble text\r\n${field('a', '1')}--XyZ--\r\nepilogue`, type)).toBe(
      `${withheld('preamble text')}\r\n${field('a', '1')}--XyZ--${withheld('\r\nepilogue')}`,
    );
    expect(bodyText(`\r\n${field('a', '1')}--XyZ--\r\n`, type)).toBe(`\r\n${field('a', '1')}--XyZ--\r\n`);
  });

  it('redacts a body cut off by the capture cap, inside a field or inside the headers', () => {
    expect(
      bodyText(`${field('a', '1')}--XyZ\r\nContent-Disposition: form-data; name="password"\r\n\r\nhun`, type),
    ).toBe(`${field('a', '1')}--XyZ\r\nContent-Disposition: form-data; name="password"\r\n\r\n${marker('hun')}`);
    expect(bodyText(`${field('a', '1')}--XyZ\r\nContent-Disposition: form-da`, type)).toBe(
      `${field('a', '1')}--XyZ\r\nContent-Disposition: form-da`,
    );
  });

  it('reads a part name given only in its extended form, and keeps a binary part placeholder', () => {
    const disposition = `Content-Disposition: form-data; name*=UTF-8''client%5Fsecret`;
    const binary = part('Content-Disposition: form-data; name="f"; filename="a.png"', '[binary, 9 bytes]');
    expect(bodyText(`${part(disposition, 's3')}${binary}--XyZ--`, type)).toBe(
      `${part(disposition, marker('s3'))}${binary}--XyZ--`,
    );
  });

  it('redacts a JSON field cut off by the capture cap, and every line of a folded sensitive header', () => {
    const cut = `--XyZ\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n{"password":"hun`;
    expect(bodyText(cut, type)).toBe(
      `--XyZ\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n{"password":${JSON.stringify(marker('hun'))}`,
    );
    const name = 'Content-Disposition: form-data; name="n"';
    const folded = part(`${name}\r\nAuthorization: Bearer\r\n eyJ.sig\r\nX-Other: 1\r\n\tstill`, 'v');
    const redactedHeaders = `${name}\r\nAuthorization: ${marker('Bearer')}\r\n ${marker('eyJ.sig')}\r\nX-Other: 1\r\n\tstill`;
    expect(bodyText(`${folded}--XyZ--`, type)).toBe(`${part(redactedHeaders, 'v')}--XyZ--`);
  });

  it('is not read as JSON because of a JSON type parameter', () => {
    const related = `${part('Content-Type: application/json', '{"a":1}')}${part('Content-Type: text/plain', 'api_key=abc')}--XyZ--`;
    expect(bodyText(related, 'multipart/related; boundary=XyZ; type="application/json"')).toBe(
      `${part('Content-Type: application/json', '{"a":1}')}${part('Content-Type: text/plain', withheld('api_key=abc'))}--XyZ--`,
    );
  });

  it('takes only a whole delimiter line as a delimiter', () => {
    const body = `${field('a', '1\r\n--XyZW\r\n--XyZ-x')}--XyZ--`;
    expect(bodyText(body, type)).toBe(body);
  });

  it('withholds a part with no blank line after its headers, unless it is the last one, cut off', () => {
    const malformed = '--XyZ\r\nContent-Disposition: form-data; name="password"\r\nhunter2';
    expect(bodyText(`${malformed}\r\n--XyZ--`, type)).toBe(`--XyZ\r\n${withheld(malformed.slice(7))}\r\n--XyZ--`);
    expect(bodyText(malformed, type)).toBe(
      `--XyZ\r\nContent-Disposition: form-data; name="password"\r\n${withheld('hunter2')}`,
    );
  });

  it('withholds a multipart body with no boundary, or one that does not split on it', () => {
    expect(redactBody(field('access_token', 'x'), 'multipart/form-data', fp)).toEqual({ withheld: true });
    expect(redactBody('password=x', type, fp)).toEqual({ withheld: true });
  });
});

describe('redactBody on an event stream', () => {
  it('redacts JSON data lines, keeps event, id and retry, and withholds other values (a [DONE] sentinel too)', () => {
    const stream =
      'retry: 3000\nevent: token\nid: 7\ndata: {"access_token":"a","delta":"hi"}\n\n' +
      ': keep-alive\r\ndata: [DONE]\r\ndata:plain words\r\ndata\r\nUnauthorized\r\ndata: {"token": "cut' +
      '\n\ndata: [INFO] Bearer abc';
    expect(bodyText(stream, 'text/event-stream; charset=utf-8')).toBe(
      `retry: 3000\nevent: token\nid: 7\ndata: ${JSON.stringify({ access_token: marker('a'), delta: 'hi' })}\n\n` +
        `: ${withheld('keep-alive')}\r\ndata: ${withheld('[DONE]')}\r\ndata:${withheld('plain words')}\r\ndata\r\n` +
        `${withheld('Unauthorized')}\r\ndata: {"token": ${JSON.stringify(marker('cut'))}` +
        `\n\ndata: ${withheld('[INFO] Bearer abc')}`,
    );
  });

  it('reads the data lines of one event together, so JSON spread over several lines is redacted', () => {
    const stream = 'event: done\ndata: {\ndata:   "api_key": "k",\ndata:   "n": 1\ndata: }\n\ndata: {"n": 2}\n';
    expect(bodyText(stream, 'text/event-stream')).toBe(
      `event: done\ndata: ${JSON.stringify({ api_key: marker('k'), n: 1 })}\n\ndata: {"n": 2}\n`,
    );
    const plain = 'data: {\r\ndata:   "n": 1\r\ndata: }\r\n';
    expect(bodyText(plain, 'text/event-stream')).toBe(plain);
  });

  it('withholds the data lines of an event that is not JSON, line by line', () => {
    expect(bodyText('data: {not json\ndata: Bearer abc\n\n', 'text/event-stream')).toBe(
      `data: ${withheld('{not json')}\ndata: ${withheld('Bearer abc')}\n\n`,
    );
  });

  it('keeps numeric event ids and redacts any other id', () => {
    expect(bodyText('id: 42\nid: tok_abc\nid\n', 'text/event-stream')).toBe(`id: 42\nid: ${marker('tok_abc')}\nid\n`);
  });
});

describe('redactBody on newline-delimited JSON', () => {
  it('redacts each line of an ndjson or jsonl body', () => {
    const body = '{"token":"a","n":1}\n{"n":2}\n';
    const expected = `{"token":${JSON.stringify(marker('a'))},"n":1}\n{"n":2}\n`;
    expect(bodyText(body, 'application/x-ndjson')).toBe(expected);
    expect(bodyText(body, 'application/jsonl; charset=utf-8')).toBe(expected);
  });

  it('withholds an ndjson body that is not JSON', () => {
    expect(redactBody('Bearer abc\n', 'application/x-ndjson', fp)).toEqual({ withheld: true });
  });
});
