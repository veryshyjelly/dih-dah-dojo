// The gateway authenticates each Worker separately. Never take the upstream
// host, application prefix, forwarding headers or Access identity from a user.
const project = 'dojo';
const origin = 'https://dojo.veryshyjelly.in';
const appCookie = /^(?:__Secure-)?better-auth\.[\w.-]+=/;

function failure(status) {
  return Response.json(
    { error: 'API request unavailable.' },
    {
      status,
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}

export default {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    if (pathname !== '/api' && !pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (/\/\/|%(?:2f|5c|25|00|2e)/i.test(pathname)) return failure(400);
    if (!['GET', 'HEAD', 'POST', 'OPTIONS'].includes(request.method)) return failure(405);
    const caller = request.headers.get('Origin');
    if (request.method === 'POST' && caller !== origin) return failure(403);
    if (!env.GATEWAY_CLIENT_ID || !env.GATEWAY_CLIENT_SECRET) return failure(503);

    const headers = new Headers();
    for (const key of [
      'Accept',
      'Content-Type',
      'Origin',
      'Sec-Fetch-Site',
      'Sec-Fetch-Mode',
      'Sec-Fetch-Dest',
    ]) {
      const value = request.headers.get(key);
      if (value !== null) headers.set(key, value);
    }
    const cookies = (request.headers.get('Cookie') || '')
      .split(';')
      .map((c) => c.trim())
      .filter((c) => appCookie.test(c));
    if (cookies.length) headers.set('Cookie', cookies.join('; '));
    headers.set('CF-Access-Client-Id', env.GATEWAY_CLIENT_ID);
    headers.set('CF-Access-Client-Secret', env.GATEWAY_CLIENT_SECRET);
    try {
      const upstream = await fetch(`https://api.veryshyjelly.in/${project}${pathname}${search}`, {
        method: request.method,
        headers,
        body: request.body,
        redirect: 'manual',
        cache: 'no-store',
      });
      // Only the matching HTTPRoute stamps responses. Never serve an Access
      // login page or a redirect from the legacy origin as a frontend response.
      if (upstream.headers.get('X-Cantor-App') !== project) return failure(502);
      const result = new Headers({
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      for (const key of [
        'Content-Type',
        'Content-Disposition',
        'Content-Encoding',
        'Retry-After',
        'Location',
      ]) {
        const value = upstream.headers.get(key);
        if (value !== null) result.set(key, value);
      }
      const setCookies = upstream.headers.getSetCookie?.() ?? upstream.headers.getAll('Set-Cookie');
      for (const cookie of setCookies) {
        if (appCookie.test(cookie) && !/;\s*domain\s*=/i.test(cookie))
          result.append('Set-Cookie', cookie);
      }
      return new Response(upstream.body, { status: upstream.status, headers: result });
    } catch {
      return failure(502);
    }
  },
};
