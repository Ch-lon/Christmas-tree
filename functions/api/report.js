import { ID, json, key, newId, reportKey } from '../../lib/gift.js';

const REPORT_LIMIT = 2048;
const ERROR_LIMIT = 200;
const UA_LIMIT = 300;
// done：照片都挂上了；failed：重试几次还是没取到；expired：礼物过期；left：还没下完就离开了页面；local：这台手机之前存过，直接读本机
const OUTCOMES = ['done', 'failed', 'expired', 'left', 'local'];

/** 毫秒数、字节数这类非负整数，不合格记成 null */
const count = (value) => (Number.isFinite(value) && value >= 0 ? Math.round(value) : null);

/** 看礼物的人那边加载得怎么样，页面自动发来。只记时间、字节数、报错和 UA */
export async function onRequestPost({ request, env }) {
  const declared = Number(request.headers.get('content-length'));
  if (declared > REPORT_LIMIT) return json({ error: 'too-large' }, 413);
  const text = await request.text();
  if (text.length > REPORT_LIMIT) return json({ error: 'too-large' }, 413);
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  if (!input || typeof input.gift !== 'string' || !ID.test(input.gift) || !OUTCOMES.includes(input.outcome)) {
    return json({ error: 'bad-request' }, 400);
  }
  // 只给存在的礼物记，免得被随便写
  if (!(await env.GIFTS.head(key(input.gift)))) return json({ error: 'not-found' }, 404);
  const report = {
    at: new Date().toISOString(),
    gift: input.gift,
    outcome: input.outcome,
    ms: count(input.ms),
    textMs: count(input.textMs),
    received: count(input.received),
    total: count(input.total),
    tries: count(input.tries),
    error: typeof input.error === 'string' ? input.error.slice(0, ERROR_LIMIT) : '',
    ua: (request.headers.get('user-agent') ?? '').slice(0, UA_LIMIT),
  };
  await env.GIFTS.put(reportKey(input.gift, `${Date.now()}-${newId()}`), JSON.stringify(report), {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
  });
  return json({ ok: true }, 201);
}
