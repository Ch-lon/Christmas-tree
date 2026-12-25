import { hasEditorSession } from '../../../lib/auth.js';
import { ID, json, reportPrefix } from '../../../lib/gift.js';

const SHOW_LIMIT = 50;

/** 管理员查看一份礼物的加载记录，新的在前，最多 50 条；先在 /editor.html 登录 */
export async function onRequestGet({ request, params, env }) {
  if (!(await hasEditorSession(request, env))) return json({ error: 'unauthorized' }, 401);
  if (!ID.test(params.id)) return json({ error: 'not-found' }, 404);
  const listed = await env.GIFTS.list({ prefix: reportPrefix(params.id) });
  const names = listed.objects.map((object) => object.key).sort().reverse().slice(0, SHOW_LIMIT);
  const reports = [];
  for (const name of names) {
    const object = await env.GIFTS.get(name);
    // 列出来之后刚好过期删掉的，跳过
    if (object) reports.push(JSON.parse(await object.text()));
  }
  const response = json(reports);
  response.headers.set('cache-control', 'no-store');
  return response;
}
