# 圣诞树

一棵会发光的粒子圣诞树。挂上你的照片和视频，换上你的音乐，点一下树顶的星星洒下金粉，再把整棵树分享给别人

在线体验：https://xmas.heyoct.com

## 功能

- WebGL 粒子光雕树，散开成一朵定格的烟花，拖动旋转、滚轮或双指缩放
- 照片和视频挂成拍立得卡片，卡片下面可以写一行字
- 片头：粒子聚成树后停在微光里，标题和祝福语在画面中间写出来，再滑回角落，树随之点亮；点一下屏幕跳过
- 在「更多」里写一句祝福语，显示在标题下面
- 主题：在「更多」里打开，进入后只留配色面板，放在树下方居中，点完成或按 Esc 回去。五套预设（玫瑰金、松林、霜雪、星梦、香槟），也能自己挑树、灯光、点缀、天空四个主色，其余配色按规则推出来，树身、灯光、球饰、极光、夜空、礼物、贺卡与标题整套协调换色，切换时平滑过渡
- 默认开启八音盒编配的公有领域圣诞曲和音效；浏览器限制自动播放时，第一次点击或按键后开始播放。也能换成自己的音乐
- 音效与八音盒同调：星星洒金粉、散开聚合的风声、拿起放下卡片的相纸声，不开音乐也能听到
- 手势操作：握拳聚合、张开散开、捏住拿起照片（摄像头画面只在本机处理，识别在后台线程里跑，不拖慢画面）
- 分享链接：照片、视频、字、祝福语、主题和音乐存到服务器上，对方点开就能看到，30 天后自动删除。祝福语和主题先取先显示，照片边下边在底部提示进度，网络断了自动重试，一共试 3 次。音乐和音效默认开启；受浏览器限制时，对方点一下屏幕后开始播放。散开与否等状态不带过去，每个人第一次打开都看默认的出场
- 加载记录：对方打开分享链接后，页面自动把这次加载的结果（下完了、失败、过期、没下完就离开、读的本机）、用时、收到的字节数、重试次数、报错和 UA 发回服务器，和礼物一起 30 天后删除，不记 IP
- 分享文件：打包成一个能离线双击打开的 HTML，不经过服务器

## 目录

- `src/page.html`：页面源头，样式、脚本、字体、手势模型全部内联成一个文件，本身就能离线双击打开
- `src/runtime.js`：分享文件、分享链接、按链接或内嵌数据读取礼物，构建时内联进页面
- `src/diagnose.js`：诊断面板，打开 10 秒后在顶部显示浏览器内核、特性支持与报错，用来排查微信等内置浏览器的兼容问题
- `src/_headers`：`assets/` 下的文件名带内容哈希，缓存一年
- `scripts/build.mjs`：由 `src/page.html` 生成 `public/`（不进 git）
  - `index.html`：访客只读网页版，首屏约 0.2 MB。字体按字分片下载，手势的 wasm 与模型（约 8 MB）点开手势时才下载
  - `editor.html`：管理员编辑页，需密码登录；分享上传接口也验证登录状态
  - `offline.html`：完整单文件，网页版的「分享文件」以它为底打包
  - `diagnose.html`：网页版加诊断面板
- `functions/api/auth/`：管理员登录、会话检查和退出
- `functions/api/share.js`：`POST /api/share`，收下礼物存进 R2，返回编号
- `functions/api/share/[id].js`：`GET /api/share/<编号>`，取回礼物，响应头 `x-gift-bytes` 是礼物原始大小；加 `?part=text` 只取祝福语、主题、配色和设置
- `functions/api/report.js`：`POST /api/report`，收下看礼物的人那边自动发来的加载记录，存在 `shares/reports/<编号>/`
- `functions/api/report/[id].js`：`GET /api/report/<编号>`，管理员查看这份礼物的加载记录，新的在前，最多 50 条
- `lib/gift.js`：礼物请求大小上限（100 MB）、条数上限（24）与字段校验
- `server/server.mjs`：在自己的服务器上跑分享和加载记录接口，与 Cloudflare 共用同一份处理函数，礼物存在本地磁盘
- `server/nginx.conf`：自己服务器上的 nginx 站点配置：静态文件、缓存、限流、转发接口
- `scripts/deploy-server.sh`：部署到自己的服务器

## 命令

- `npm install`：安装 wrangler
- `npm run build`：生成 `public/`
- `npm run dev`：构建并本机运行，R2 用本地模拟，http://localhost:8788
- `npm run deploy`：部署到 Cloudflare Pages
- `npm run serve`：只跑分享接口，http://localhost:8787
- `npm run deploy:server`：部署到自己的服务器

## 编辑入口与只读分享

- 访客打开网站首页：只能浏览和操作树；打开 `/?g=<编号>` 分享链接后，也能使用手势、更换主题和换音乐（换的音乐只保存在本机），但不能上传照片或视频、编辑祝福或再创建分享链接。
- 管理员打开 `/editor.html`：输入管理员密码后可编辑内容、上传照片或音乐，并生成访客只读的分享链接。
- 编辑会话 12 小时后过期。分享链接中的礼物存在 R2，按桶的生命周期规则 30 天后删除。
- 分享链接是内容快照；后续修改后需要重新生成链接。
- 查看对方打开得怎么样：先在 `/editor.html` 登录，再在同一个浏览器打开 `/api/report/<编号>`。

部署后为 Pages 项目设置两个密钥，不要提交到 Git：

```
npx wrangler pages secret put EDITOR_PASSWORD --project-name xmas
npx wrangler pages secret put EDITOR_SESSION_SECRET --project-name xmas
```

`EDITOR_PASSWORD` 使用至少 16 个字符的强密码。`EDITOR_SESSION_SECRET` 使用随机生成的至少 32 字节密钥，例如通过 `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` 生成；在 Wrangler 提示时粘贴，不要发到聊天或写进源码。

绑定自己的 Cloudflare 域名后，建议在 WAF 为 `/api/auth/login` 设置登录限流，并为 `/api/share` 的 POST 请求设置上传限流。

## 部署到自己的服务器

xmas.heyoct.com 部署在首尔的服务器上，国内访问比 Cloudflare 免费版快得多。服务器上需要 docker、nginx 和 HTTPS 证书，登录账号能免密 sudo

```
XMAS_HOST=用户@服务器 npm run deploy:server
```

脚本会构建并把页面与接口代码传到 `/srv/xmas/releases/<时间>`，切换 `/srv/xmas/current` 到新版本，起一个只听本机 8787 端口的 `node:22-alpine` 容器跑 `server/server.mjs`，并装一条每天清理 30 天前礼物的定时任务。礼物存在 `/srv/xmas/data/shares/<编号>.json`，发现违规内容按编号删除即可

首次部署后，把 `server/nginx.conf` 里的域名和证书路径改成自己的，放进 nginx：

```
sudo cp server/nginx.conf /etc/nginx/sites-available/xmas
sudo ln -s /etc/nginx/sites-available/xmas /etc/nginx/sites-enabled/xmas
sudo nginx -t && sudo systemctl reload nginx
```

最后把域名的 A 记录指向服务器

## 部署到自己的 Cloudflare

先在 Cloudflare 后台开通 R2，然后：

```
npx wrangler login
npx wrangler r2 bucket create xmas-gifts
npx wrangler r2 bucket lifecycle add xmas-gifts expire-shares shares/ --expire-days 30 --force
npx wrangler pages project create xmas --production-branch main
npm run deploy
```

再到 Workers & Pages → xmas → Custom domains 绑定自己的域名

上线后建议：

- 在域名的 Security → WAF → Rate limiting rules 加一条：路径等于 `/api/share` 且方法为 POST 时，同一 IP 每 10 分钟最多 10 次，防止被刷存储
- 访客上传的内容存在你的账号下，发现违规内容在 R2 的 `xmas-gifts` 桶里按编号删除 `shares/<编号>.json`

## 第三方资源

页面里内联了以下资源，各自沿用原许可：

- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 的 wasm 与 Hand Landmarker 模型：Apache License 2.0
- [Long Cang](https://fonts.google.com/specimen/Long+Cang)、[Pinyon Script](https://fonts.google.com/specimen/Pinyon+Script)、[Archivo](https://fonts.google.com/specimen/Archivo)、[Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC)（子集）：SIL Open Font License 1.1

其余代码以 MIT 许可开源，见 [LICENSE](LICENSE)
