const COOKIE = 'xmas_editor_session';
const SESSION_SECONDS = 12 * 60 * 60;
const encoder = new TextEncoder();

const bytesToBase64Url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const safeEqual = (left, right) => {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let mismatch = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) mismatch |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return mismatch === 0;
};

function sessionSecret(env) {
  const secret = env.EDITOR_SESSION_SECRET;
  return typeof secret === 'string' && encoder.encode(secret).length >= 32 ? secret : null;
}

async function signature(expires, secret) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return bytesToBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(String(expires)))));
}

export function authConfigured(env) {
  return typeof env.EDITOR_PASSWORD === 'string' && env.EDITOR_PASSWORD.length >= 16 && sessionSecret(env) !== null;
}

export async function hasEditorSession(request, env) {
  const secret = sessionSecret(env);
  if (!secret) return false;
  const cookies = request.headers.get('cookie') ?? '';
  const value = cookies
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE + '='))
    ?.slice(COOKIE.length + 1);
  if (!value) return false;
  const [expiresText, supplied] = value.split('.');
  const expires = Number(expiresText);
  if (!Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000) || !supplied) return false;
  return safeEqual(supplied, await signature(expires, secret));
}

export async function createSessionCookie(env) {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const value = `${expires}.${await signature(expires, sessionSecret(env))}`;
  return `${COOKIE}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}`;
}

export const clearSessionCookie = () => `${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
