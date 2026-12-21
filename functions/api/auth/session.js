import { authConfigured, hasEditorSession } from '../../../lib/auth.js';
import { json } from '../../../lib/gift.js';

export async function onRequestGet({ request, env }) {
  if (!authConfigured(env)) return json({ error: 'auth-not-configured' }, 503);
  if (!(await hasEditorSession(request, env))) return json({ error: 'unauthorized' }, 401);
  const response = json({ authenticated: true });
  response.headers.set('cache-control', 'no-store');
  return response;
}
