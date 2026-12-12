import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const origin = 'https://dojo.veryshyjelly.in';
const env = {
  GATEWAY_CLIENT_ID: 'worker',
  GATEWAY_CLIENT_SECRET: 'fixture',
  ASSETS: { fetch: () => new Response('studio') },
};
const request = (path, options) => new Request(origin + path, options);
const run = (path, options) => worker.fetch(request(path, options), env);
const cookie = '__Secure-better-auth.session_token';

test('asset fallback is separate from API errors', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => new Response('Access login'));
  assert.equal(await (await run('/apiary')).text(), 'studio');
  assert.equal((await worker.fetch(request('/api'), {})).status, 503);
  assert.equal((await run('/api/a%2Fb')).status, 400);
  assert.equal(
    (await run('/api/path', { method: 'POST', headers: { Origin: 'https://other.example' } }))
      .status,
    403,
  );
  assert.equal(upstream.mock.callCount(), 0);
  assert.equal((await run('/api')).status, 502);
  upstream.mock.mockImplementation(
    async () => new Response('other', { headers: { 'X-Cantor-App': 'wrong' } }),
  );
  assert.equal((await run('/api/path')).status, 502);
});

test('forwards one streamed request and only project credentials, without following redirects', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => {
    const headers = new Headers({ 'X-Cantor-App': 'dojo', Location: '/done' });
    for (const c of [
      `${cookie}=new`,
      `${cookie}=; Max-Age=0`,
      'CF_Authorization=internal',
      `${cookie}=bad; Domain=.veryshyjelly.in`,
    ]) {
      headers.append('Set-Cookie', `${c}; Secure; HttpOnly; Path=/`);
    }
    return new Response(null, { status: 302, headers });
  });
  const response = await run('/api/test?a=b%20c', {
    method: 'POST',
    body: 'one',
    headers: {
      Origin: origin,
      'Sec-Fetch-Site': 'same-origin',
      'CF-Access-Client-Secret': 'bogus',
      'X-Forwarded-Host': 'bad',
      Cookie: `CF_Authorization=other; ${cookie}=old`,
    },
  });
  assert.equal(upstream.mock.callCount(), 1);
  const [url, init] = upstream.mock.calls[0].arguments;
  assert.equal(url, 'https://api.veryshyjelly.in/dojo/api/test?a=b%20c');
  assert.equal(init.method, 'POST');
  assert.equal(await new Response(init.body).text(), 'one');
  assert.equal(init.headers.get('Cookie'), `${cookie}=old`);
  assert.equal(init.headers.get('Origin'), origin);
  assert.equal(init.headers.get('Sec-Fetch-Site'), 'same-origin');
  assert.equal(init.headers.get('CF-Access-Client-Secret'), 'fixture');
  assert.equal(init.headers.has('X-Forwarded-Host'), false);
  assert.equal(init.redirect, 'manual');
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('Location'), '/done');
  assert.deepEqual(response.headers.getSetCookie(), [
    `${cookie}=new; Secure; HttpOnly; Path=/`,
    `${cookie}=; Max-Age=0; Secure; HttpOnly; Path=/`,
  ]);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
});

test('preserves an upstream conflict and does not retry an uncertain write', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'conflict' }, { status: 409, headers: { 'X-Cantor-App': 'dojo' } }),
  );
  const response = await run('/api/test');
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'conflict' });
  upstream.mock.mockImplementation(async () => {
    throw new Error('unavailable');
  });
  assert.equal(
    (await run('/api/test', { method: 'POST', headers: { Origin: origin } })).status,
    502,
  );
  assert.equal(upstream.mock.callCount(), 2);
});
