import { clearSessionCookie } from '../../../lib/auth.js';
import { json } from '../../../lib/gift.js';

export async function onRequestPost() {
  const response = json({ authenticated: false });
  response.headers.set('set-cookie', clearSessionCookie());
  response.headers.set('cache-control', 'no-store');
  return response;
}
