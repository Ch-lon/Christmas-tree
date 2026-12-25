// 在自己的服务器上跑分享接口：复用 functions/ 里与 Cloudflare 同一份处理函数，礼物存在本地磁盘
// 静态文件由 nginx 直接发，这里只管 /api/share 和 /api/report，见 server/nginx.conf
import { createServer } from 'node:http';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { onRequestPost as onReportPost } from '../functions/api/report.js';
import { onRequestGet as onReportGet } from '../functions/api/report/[id].js';
import { onRequestPost } from '../functions/api/share.js';
import { onRequestGet } from '../functions/api/share/[id].js';
import { json } from '../lib/gift.js';

const DATA = process.env.DATA_DIR ?? 'data';
const PORT = Number(process.env.PORT ?? 8787);

const missing = (error) => {
  if (error.code === 'ENOENT') return null;
  throw error;
};

/** 与 R2 绑定同样的 put / get / head / list，键就是相对 DATA 的路径；先写临时文件再改名，读的人不会读到半份 */
const env = {
  GIFTS: {
    async put(key, text) {
      const file = join(DATA, key);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(`${file}.tmp`, text);
      await rename(`${file}.tmp`, file);
    },
    async get(key) {
      try {
        const body = await readFile(join(DATA, key));
        return { body, size: body.length, text: async () => body.toString('utf8') };
      } catch (error) {
        return missing(error);
      }
    },
    async head(key) {
      try {
        return { size: (await stat(join(DATA, key))).size };
      } catch (error) {
        return missing(error);
      }
    },
    /** 只按目录列：前缀以 / 结尾，列出这个目录下的 .json */
    async list({ prefix }) {
      try {
        const names = await readdir(join(DATA, prefix));
        return { objects: names.filter((name) => name.endsWith('.json')).map((name) => ({ key: prefix + name })) };
      } catch (error) {
        if (error.code === 'ENOENT') return { objects: [] };
        throw error;
      }
    },
  },
};

async function route(req) {
  const url = new URL(req.url, 'http://localhost');
  const headers = Object.entries(req.headers).filter(([, value]) => typeof value === 'string');
  const post = () => new Request(url, { method: 'POST', headers, body: Readable.toWeb(req), duplex: 'half' });
  if (url.pathname === '/api/share' || url.pathname === '/api/report') {
    if (req.method !== 'POST') return json({ error: 'method-not-allowed' }, 405);
    return url.pathname === '/api/share' ? onRequestPost({ request: post(), env }) : onReportPost({ request: post(), env });
  }
  const match = url.pathname.match(/^\/api\/(share|report)\/([^/]+)$/);
  if (match) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method-not-allowed' }, 405);
    const request = new Request(url, { headers });
    const params = { id: match[2] };
    return match[1] === 'share' ? onRequestGet({ request, params, env }) : onReportGet({ request, params, env });
  }
  return json({ error: 'not-found' }, 404);
}

const server = createServer(async (req, res) => {
  let response;
  try {
    response = await route(req);
  } catch (error) {
    console.error(error);
    response = json({ error: 'server-error' }, 500);
  }
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(req.method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer()));
});

server.listen(PORT, () => console.log(`分享接口：http://localhost:${PORT}/api/share，礼物存在 ${DATA}`));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
