// 由单文件源 src/page.html 生成 public/：
// - offline.html：完整单文件，本地双击与「分享文件」都用它
// - index.html：网页版，字体、手势资源与按需脚本拆进 assets/，文件名带内容哈希，长期缓存
// - diagnose.html：网页版加诊断面板，用来排查内置浏览器的兼容问题
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const src = (name) => join(root, 'src', name);
const OUT = join(root, 'public');
const ASSETS = join(OUT, 'assets');

const read = (path) => readFileSync(path, 'utf8');
const mb = (text) => `${(Buffer.byteLength(text) / 1024 / 1024).toFixed(2)} MB`;
const inlineSafe = (code, name) => {
  if (/<\/script|<!--/i.test(code)) throw new Error(`${name} 里不能出现 </script 或 <!--`);
  return code;
};

function replaceOnce(html, pattern, replace, label) {
  let hits = 0;
  const out = html.replace(pattern, (...args) => (hits++, typeof replace === 'function' ? replace(...args) : replace));
  if (hits !== 1) throw new Error(`${label} 应该匹配一次，实际 ${hits} 次`);
  return out;
}

function withViewOnly(html) {
  const styles = `<style id="xmas-view-only">
    .toolbar [data-action="upload"],
    [data-action="share"],
    [data-action="export"],
    [data-action="greeting"],
    [data-action="greeting-done"],
    [data-upload-input],
    [data-greeting-input],
    [data-caption-input],
    .writer,
    .focus-bar {
      display: none !important;
    }
    html:not([data-shared-gift]) .toolbar [data-action="gesture"],
    html:not([data-shared-gift]) [data-action="track"],
    html:not([data-shared-gift]) [data-action="default-track"],
    html:not([data-shared-gift]) #xmas-sound input[type="file"],
    html:not([data-shared-gift]) [data-theme-open],
    html:not([data-shared-gift]) [data-theme-pick],
    html:not([data-shared-gift]) [data-tone],
    html:not([data-shared-gift]) .theme-panel,
    html:not([data-shared-gift]) .lens {
      display: none !important;
    }
  </style>`;
  return replaceOnce(html, '</head>', `${styles}</head>`, '只读展示样式');
}

function withEditor(html) {
  const styles = `<style id="xmas-editor-gate-styles">
    #xmas-editor-gate {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: grid;
      place-items: center;
      padding: 1.5rem;
      color: #fff;
      background: rgba(5, 9, 20, .97);
      font: 16px/1.5 system-ui, sans-serif;
    }
    #xmas-editor-gate[hidden],
    #xmas-editor-logout[hidden] {
      display: none !important;
    }
    #xmas-editor-login {
      display: grid;
      gap: 1rem;
      width: min(100%, 24rem);
      padding: 1.5rem;
      border: 1px solid rgba(255, 255, 255, .2);
      border-radius: 1rem;
      background: #101725;
    }
    #xmas-editor-login input,
    #xmas-editor-login button,
    #xmas-editor-logout {
      padding: .75rem 1rem;
      border: 1px solid rgba(255, 255, 255, .25);
      border-radius: .6rem;
      color: inherit;
      background: #1b2940;
      font: inherit;
    }
    #xmas-editor-login p {
      min-height: 1.5em;
      margin: 0;
    }
    #xmas-editor-logout {
      position: fixed;
      z-index: 2147483646;
      top: 1rem;
      right: 1rem;
    }
  </style>`;
  const gate = `<div id="xmas-editor-gate" role="dialog" aria-modal="true" aria-labelledby="xmas-editor-title">
    <form id="xmas-editor-login">
      <strong id="xmas-editor-title">编辑入口</strong>
      <label for="xmas-editor-password">管理员密码</label>
      <input id="xmas-editor-password" type="password" autocomplete="current-password" required>
      <button type="submit">登录</button>
      <p id="xmas-editor-message" role="status"></p>
    </form>
  </div>
  <button id="xmas-editor-logout" type="button" hidden>退出编辑</button>
  <script>
    (() => {
      const root = document.documentElement;
      const gate = document.getElementById('xmas-editor-gate');
      const form = document.getElementById('xmas-editor-login');
      const password = document.getElementById('xmas-editor-password');
      const message = document.getElementById('xmas-editor-message');
      const logout = document.getElementById('xmas-editor-logout');
      const showLogin = (text) => {
        gate.hidden = false;
        form.hidden = false;
        logout.hidden = true;
        message.textContent = text;
      };
      const showEditor = () => {
        root.dataset.editorAuthenticated = '';
        gate.hidden = true;
        logout.hidden = false;
      };
      const checkSession = async () => {
        try {
          const response = await fetch('/api/auth/session', { cache: 'no-store' });
          if (response.ok) return showEditor();
          showLogin(response.status === 503 ? '编辑入口尚未配置，请先设置登录密钥。' : '请输入管理员密码。');
        } catch {
          showLogin('无法连接登录服务，请检查网络后重试。');
        }
      };
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = form.querySelector('button');
        button.disabled = true;
        message.textContent = '正在登录…';
        try {
          const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ password: password.value }),
          });
          if (!response.ok) {
            message.textContent = response.status === 503 ? '编辑入口尚未配置，请先设置登录密钥。' : '密码不正确，请重试。';
            return;
          }
          password.value = '';
          showEditor();
        } catch {
          message.textContent = '无法连接登录服务，请检查网络后重试。';
        } finally {
          button.disabled = false;
        }
      });
      logout.addEventListener('click', async () => {
        try {
          await fetch('/api/auth/logout', { method: 'POST' });
          delete root.dataset.editorAuthenticated;
          showLogin('已退出编辑。');
          password.focus();
        } catch {
          showLogin('退出失败，请刷新页面后重试。');
        }
      });
      checkSession();
    })();
  </script>`;
  const page = replaceOnce(html, '</head>', `${styles}</head>`, '编辑入口样式');
  return replaceOnce(page, '</body>', `${gate}</body>`, '编辑入口登录框');
}

/** 把 src/runtime.js 内联进单文件，并确保「更多」菜单里有分享链接与分享文件。可重复执行 */
function withRuntime(html) {
  const OPEN = '<script id="xmas-gift-runtime">';
  const SHARE = '<button type="button" class="pill" data-action="share" data-astro-cid-h63hbiql>分享链接</button>';
  const EXPORT = /<button type="button" class="pill" data-action="export" data-astro-cid-h63hbiql>(?:导出|导出文件|分享文件)<\/button>/;

  const start = html.indexOf(OPEN);
  if (start < 0) throw new Error('page.html 里没找到礼物脚本');
  html = html.slice(0, start) + OPEN + inlineSafe(read(src('runtime.js')), 'runtime.js') + html.slice(html.indexOf('</script>', start));

  const exportButton = html.match(EXPORT);
  if (!exportButton) throw new Error('page.html 里没找到分享文件按钮');
  const buttons = (html.includes(SHARE) ? '' : SHARE) + exportButton[0].replace(/>[^<]+</, '>分享文件<');
  html = html.replace(EXPORT, () => buttons);
  return html.replace(/<!-- 不常用的操作：[^>]*-->/, '<!-- 不常用的操作：分享链接、分享文件、主题、祝福语、全屏、隐藏界面 -->');
}

/** 视频可能在移动端一直等不到解码事件，不能让它阻塞照片恢复和后续上传 */
function withMediaRestoreSafety(html) {
  const replacements = [
    [
      'async restore(){let e=[];try{e=await we()}catch{}for(let t of e.slice(0,24))await this.#u({kind:t.kind,media:t}).catch(()=>void 0);this.#a.length||await this.#d()}',
      'async restore(){let e=[];try{e=await we()}catch{}let t=e.slice(0,24).sort((e,t)=>Number(e.kind===`video`)-Number(t.kind===`video`));for(let e of t)await this.#u({kind:e.kind,media:e}).catch(()=>void 0);this.#a.length||await this.#d()}',
      '照片优先恢复',
    ],
    [
      'async add(e){let t=e.slice(0,this.room);this.#c()||this.#f();let n=0;',
      'async add(e){let t=e.slice(0,this.room).sort((e,t)=>Number(e.kind===`video`)-Number(t.kind===`video`));this.#c()||this.#f();let n=0;',
      '上传时照片优先处理',
    ],
    [
      'await new Promise((e,t)=>{r.addEventListener(`loadeddata`,()=>e(),{once:!0}),r.addEventListener(`error`,()=>t(Error(`\u89c6\u9891\u8bfb\u4e0d\u51fa\u6765`)),{once:!0})})',
      'await new Promise((e,t)=>{let n;const o=()=>{clearTimeout(n);r.removeEventListener(`error`,i);e()},i=()=>{clearTimeout(n);r.removeEventListener(`loadeddata`,o);t(Error(`\u89c6\u9891\u8bfb\u4e0d\u51fa\u6765`))};n=setTimeout(()=>{r.removeEventListener(`loadeddata`,o);r.removeEventListener(`error`,i);t(Error(`\u89c6\u9891\u52a0\u8f7d\u8d85\u65f6`))},8000);r.addEventListener(`loadeddata`,o,{once:!0});r.addEventListener(`error`,i,{once:!0})})',
      '视频解码超时',
    ],
  ];
  for (const [before, after, label] of replacements) {
    if (html.includes(after) || html.includes('x5-playsinline')) continue;
    html = replaceOnce(html, before, after, label);
  }
  // ?????????????????????? play() ?????????????????? play()
  if (!html.includes('x5-playsinline')) {
    const kick = '`const kick=()=>{r.play().catch(()=>void 0)},wx=()=>kick();document.addEventListener(`WeixinJSBridgeReady`,wx),document.addEventListener(`touchstart`,kick,{once:!0,passive:!0}),document.addEventListener(`pointerdown`,kick,{once:!0,passive:!0});const off=()=>{document.removeEventListener(`WeixinJSBridgeReady`,wx),document.removeEventListener(`touchstart`,kick),document.removeEventListener(`pointerdown`,kick)};';
    const setup =
      'r.muted=!0,r.defaultMuted=!0,r.loop=!0,r.playsInline=!0,r.preload=`auto`;for(let e of[`muted`,`playsinline`,`webkit-playsinline`,`x5-playsinline`])r.setAttribute(e,``);' +
      'r.style.cssText=`position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1`;r.src=URL.createObjectURL(t),document.body.appendChild(r);' +
      kick.slice(1, -1) + ';try{await new Promise';
    const patches = [
      ['r.muted=!0,r.loop=!0,r.playsInline=!0,r.preload=`auto`,r.src=URL.createObjectURL(t);try{await new Promise', setup, '??????'],
      [
        'r.addEventListener(`loadeddata`,o,{once:!0});r.addEventListener(`error`,i,{once:!0})})}catch(e){throw URL.revokeObjectURL(r.src),e}return this.#e.set',
        'r.addEventListener(`loadeddata`,o,{once:!0});r.addEventListener(`canplay`,o,{once:!0});r.addEventListener(`error`,i,{once:!0});r.readyState>=2?o():(r.load(),kick())})}catch(e){throw off(),URL.revokeObjectURL(r.src),r.remove(),e}off();return this.#e.set',
        '??????',
      ],
      ['t.video.pause(),URL.revokeObjectURL(t.video.src),', 't.video.pause(),t.video.remove(),URL.revokeObjectURL(t.video.src),', '????'],
    ];
    for (const [before, after, label] of patches) html = replaceOnce(html, before, () => after, label);
  }
  return html;
}

/** 写进 assets/，返回站内地址。同样的内容得到同样的文件名 */
function emit(name, extension, bytes) {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 10);
  const file = `${name}.${hash}${extension}`;
  writeFileSync(join(ASSETS, file), bytes);
  return `./assets/${file}`;
}

/** 单文件拆成网页版：页面只留结构、样式与入口脚本，大件按需从 assets/ 取 */
function split(html) {
  // 手势的 wasm、加载器与模型：原来藏在页尾，改成开启手势时再下载，交给 Worker 解压
  const lazy = {};
  html = html.replace(/<script type="text\/plain" id="(xmas-asset-\d+)">([^<]*)<\/script>/g, (_, id, data) => {
    lazy[id] = emit(id, '.lzma', Buffer.from(data, 'base64'));
    return '';
  });
  if (Object.keys(lazy).length !== 3) throw new Error('手势资源应该有 3 份');
  html = replaceOnce(
    html,
    /globalThis\.__xmasRaw=[^<]*?(?=<\/script>)/,
    () =>
      `const __xmasLazy=${JSON.stringify(lazy)};globalThis.__xmasRaw=ids=>Promise.all(ids.map(async id=>{const r=await fetch(__xmasLazy[id]);if(!r.ok)throw new Error("手势资源加载失败 "+r.status);return r.arrayBuffer()}));`,
    '手势解压入口',
  );

  // 字体：Long Cang 按字分片，拆开后只下载用到的分片
  html = html.replace(/url\(data:font\/(woff2|woff);base64,([A-Za-z0-9+/=]+)\)/g, (_, format, data) => `url(${emit('font', `.${format}`, Buffer.from(data, 'base64'))})`);

  // 脚本分块：import map 从 data URL 改指向文件，手势分块只在开启手势时下载
  html = replaceOnce(
    html,
    /<script type="importmap">([^<]*)<\/script>/,
    (_, json) => {
      const map = JSON.parse(json);
      for (const [name, url] of Object.entries(map.imports)) {
        const code = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
        map.imports[name] = emit(name.replace('@xmas/', '').split('.')[0], '.js', code);
      }
      return `<script type="importmap">${JSON.stringify(map)}</script>`;
    },
    'import map',
  );

  if (/data:font\/|id="xmas-asset-|data:text\/javascript/.test(html)) throw new Error('网页版里还有没拆出去的大件');
  return html;
}

const page = withMediaRestoreSafety(withRuntime(read(src('page.html'))));
writeFileSync(src('page.html'), page);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(ASSETS, { recursive: true });

const publishedPage = withViewOnly(page);
const site = split(publishedPage);
const editor = split(withEditor(page));
const diagnose = replaceOnce(site, '<meta charset="utf-8">', () => `<meta charset="utf-8"><script>${inlineSafe(read(src('diagnose.js')), 'diagnose.js')}</script>`, '诊断脚本插入点');

writeFileSync(join(OUT, 'offline.html'), publishedPage);
writeFileSync(join(OUT, 'index.html'), site);
writeFileSync(join(OUT, 'editor.html'), editor);
writeFileSync(join(OUT, 'diagnose.html'), diagnose);
copyFileSync(src('_headers'), join(OUT, '_headers'));

console.log(`offline.html ${mb(page)}，index.html ${mb(site)}，diagnose.html ${mb(diagnose)}`);
