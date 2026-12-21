import { authConfigured, createSessionCookie, safeEqual } from '../../../lib/auth.js';
import { json } from '../../../lib/gift.js';

export async function onRequestPost({ request, env }) {
  if (!authConfigured(env)) return json({ error: 'auth-not-configured' }, 503);
  if (request.headers.get('content-type')?.split(';', 1)[0] !== 'application/json') return json({ error: 'bad-request' }, 400);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'forbidden' }, 403);
  const declared = Number(request.headers.get('content-length'));
  if (declared > 1024) return json({ error: 'bad-request' }, 400);

  let input;
  try {
    const text = await request.text();
    if (text.length > 1024) return json({ error: 'bad-request' }, 400);
    input = JSON.parse(text);
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    typeof input.password !== 'string' ||
    input.password.length > 256
  )
    return json({ error: 'bad-request' }, 400);
  if (!safeEqual(input.password, env.EDITOR_PASSWORD))
    return json({ error: 'unauthorized' }, 401);

  const response = json({ authenticated: true });
  response.headers.set('set-cookie', await createSessionCookie(env));
  response.headers.set('cache-control', 'no-store');
  return response;
}
