import { ID, json, key, textOf } from '../../../lib/gift.js';

/** 按编号取回一份礼物，过期或不存在返回 404；带 ?part=text 时只回文字部分，几百字节，页面先拿它显示祝福语 */
export async function onRequestGet({ request, params, env }) {
  if (!ID.test(params.id)) return json({ error: 'not-found' }, 404);
  const gift = await env.GIFTS.get(key(params.id));
  if (!gift) return json({ error: 'not-found' }, 404);
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  if (new URL(request.url).searchParams.get('part') === 'text') {
    return new Response(JSON.stringify(textOf(JSON.parse(await gift.text()))), { headers });
  }
  // 礼物原始的字节数，页面按它算下载进度；传输时会压缩，Content-Length 对不上收到的字节
  return new Response(gift.body, { headers: { ...headers, 'x-gift-bytes': String(gift.size) } });
}
