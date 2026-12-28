# NiceZone

[个人门户](https://nicezonecoder.github.io/) · [NiceTV](https://nicezonecoder.github.io/tv/) · [工具箱](https://nicezonecoder.github.io/tools/) · [博客](https://nicezonecoder.github.io/blog/) · [关于我](https://nicezonecoder.github.io/about/)

NiceZone 是一个 GitHub Pages 静态站点。门户提供项目入口和最近更新，深色模式跟随浏览器中保存的选择。博客支持通过文章锚点分享。工具箱可导入、转换、去重和下载播放列表，也可格式化或压缩 JSON，输入内容只在本地处理。

## NiceTV

- 在订阅中心按 `/` 搜索，按格式筛选。点击星标收藏，点击名称查看完整地址、二维码和下载入口。收藏沿用原有浏览器存储。
- [直播频道](https://nicezonecoder.github.io/tv/live.html) 按分组、名称和协议筛选精选列表。选中频道可切换线路、复制播放地址。点击预览才会请求第三方媒体。只使用有权访问的资源。网页预览限 HTTPS 线路，实际播放取决于服务、地区、跨域策略及浏览器支持。
- [订阅状态](https://nicezonecoder.github.io/tv/status.html) 在当前浏览器检查本站文件格式和响应时间，另有自动更新记录入口。检查不请求第三方直播流。
- 二维码使用 qrcode-generator 2.0.4（MIT）。需要浏览器扩展 HLS 支持时，按需加载 hls.js 1.7.5 的 light 版本（Apache-2.0）。两者及许可文件随站点保存在 `tv/vendor/`。

## 目录

| 位置 | 内容 |
| --- | --- |
| `index.html`、`assets/`、`about/` | 首页、样式、交互、插图和个人主页 |
| `blog/`、`tools/` | 博客内容和浏览器端工具 |
| `tv/` | NiceTV 独立页面、脚本、插图与本地依赖 |
| `config/subscriptions.json` | NiceTV 订阅目录，每项填写名称、仓库相对路径和简介 |
| `live/m3u/`、`live/txt/` | 原始播放列表，第三方资料源单独放在各自的 `3rd/` |
| `iptv/nice.m3u`、`iptv/nice.txt` | 由同一份频道记录生成的两种订阅格式 |
| `scripts/playlist.py`、`tests/` | 整理脚本、数据检查和浏览器测试 |
| `.github/workflows/playlists.yml` | 定时生成、备份与提交 |
| `docs/` | 旧首页的资源收藏与第三方说明 |

根目录的 `iptv.m3u`、`tvbox.json`、`ck.json`、`dc.json` 和其他历史 JSON 继续使用原地址。`json/` 中的历史配置和配套文件也保留原路径。NiceTV 只列出目录里明确选定的文件。

## 本地运行

静态站点无需构建。在仓库根目录执行以下命令，访问本机 8000 端口。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

用 Python 3.12 测试过以下命令。云端环境也可以直接激活 `/workspace/.nicezone-venv`。

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python scripts/playlist.py --check
```

`--check` 对比重新计算的结果与已保存的两份订阅，不写文件。使用 Node.js 22 或更高版本运行 `node --test tests/tools.test.mjs`，验证 JSON 与播放列表转换。可选的 `python3 tests/browser_smoke.py` 需要 Playwright 和 Chromium，会临时启动本地服务，验证搜索、收藏、复制和移动布局。

## 维护精选订阅

1. 按需更新 `live/m3u/iptv_nice.m3u` 与 `live/m3u/live.m3u`。只添加可公开分发的链接。原始文件也会随站点公开，切勿提交凭证或私人地址。
2. 运行 `python scripts/playlist.py`。原来的 `python live/duplicate.py` 入口仍然可用。两者均只生成 `iptv/nice.*`，不会递归改写源目录。
3. 查看 `git diff -- iptv/`，运行测试。若要在订阅中心展示其他已有订阅，编辑 `config/subscriptions.json` 即可。

脚本将频道名和分组转为简体，保留原始 URL 和节目单属性。相同名称、地址和附加指令的记录保留首次出现的分组，保留同名备用线路。缺失或未分类的分组按名称补齐，组内按自然顺序排列，例如 CCTV2 在 CCTV10 之前。

默认精选只收录无需额外播放指令的 HTTP(S) 线路，跳过含查询参数、片段、用户信息或管道符的地址。首次整理时，两份源共 417 条记录，合并 77 条重复记录，跳过 10 条带参数记录，得到 248 个不同的频道名、330 条线路和 7 个分组。数量不代表在线状态。

### 自定义列表和延迟测量

```sh
python scripts/playlist.py live/txt/live_base.txt --output /tmp/nice-base
python scripts/playlist.py /path/to/my.m3u --output /tmp/nice-test --measure-host media.example.org
```

自定义输入要指定独立输出目录，保留带参数的地址。M3U 的附加指令保留在 M3U 中，TXT 只表示分组、名称和地址。TXT 中频道名的英文逗号会转换成中文逗号。

测量时将示例主机替换为自己有权限测试的主机。脚本只向精确匹配的 1 至 20 条符合筛选条件的地址顺序发送 HEAD 请求，超时为 4 秒，不跟随跳转。响应快的同名线路排在前面，失败的线路仍保留。响应时间不代表视频吞吐量或可播放性。定时任务不访问外部直播源。

## 自动更新和恢复

工作流合入 `main` 并启用 Actions 后，推送到 `main`、手动运行或每天北京时间 03:23 会触发检查。拉取请求只执行检查。自动更新使用仓库内的源文件，不会从网上抓取新频道。

- 在主分支运行时，先将两份输入和两份现有订阅保存为 `backup-*` 构件，保留 30 天。之后检查生成结果，两种格式不一致、源文件异常或相对旧 M3U 线路数下降超过 20% 时停止更新。
- 只有产生差异时，独立的写入任务才会提交 `iptv/nice.m3u` 和 `iptv/nice.txt`。需要仓库允许该任务写入 `main`，不会强制推送。若分支受保护，可将本地生成的产物与源文件一起提交审核。
- NiceTV 的两条自动订阅使用 GitHub Raw 的 `main` 地址。这样即使 `GITHUB_TOKEN` 的提交没有重新触发 Pages 构建，播放器也能获取新版本。其他订阅沿用 GitHub Pages 地址。
- 本地脚本替换已有文件前会备份到 `~/.local/state/nice-tv/backups/<UTC 时间>/`。内容不变时不写入也不新增备份。

恢复时先将备份解压到临时目录并比较差异。取回需要的旧版本，将两份订阅一起恢复到 `iptv/`。如果输入也有问题，请同时恢复或修正对应的 `live/m3u/` 源文件，再运行 `python scripts/playlist.py --check` 和测试，确认后提交。Git 历史也可用于找回旧版本。

## 历史数据

自动检查会验证 JSON 格式、重复字段、站内配置链接、订阅目录和非空常用播放列表。历史占位文件 `live/m3u/iptv_0000.m3u` 只有列表头。`live/txt/xxx/` 的四份旧文本含单独的地址或其他缺少频道名的行，保留原样。这些文件均未纳入精选或订阅中心。第三方接口和归档二进制文件未做可用性或安全性背书。
