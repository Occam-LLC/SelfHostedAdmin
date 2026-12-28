<p align="center"><img src="frontend/public/icon-192.png" alt="" width="96"></p>

<h1 align="center">SelfHostedAdmin</h1>

<p align="center">
<a href="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml"><img src="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT"></a>
</p>

<p align="center"><a href="README.md">English</a> · <a href="README.ja.md">日本語</a> · <b>简体中文</b> · <a href="README.ko.md">한국어</a></p>

面向运行在你自己机器上的 GitHub 自托管 Runner 的 Web 仪表盘。GitHub 只能告诉你 Runner 是否在线；SelfHostedAdmin 还能告诉你它正在做什么、近期表现如何，以及机器是否跟得上。它读取 Runner 的本地文件和进程，因此**不需要 GitHub 令牌**。

![概览](docs/screenshots/overview.zh-CN.png)

## 功能

- **概览** — 告警（Runner 停止、作业明显慢于平常、失败、磁盘将满）、运行中的作业及其当前步骤，以及最近24小时的情况
- **作业列表** — 最近30天的全部作业，每页25条，可按时间范围、结果、Runner 和作业种类筛选
- **作业详情** — 各步骤的结果与耗时、缓存命中与未命中，以及该作业自己的**日志**（运行时实时更新，结束后保留30天）
- **分析** — 每种作业的成功率、耗时中位数、最长与总时间，以及繁忙时段
- **Runner** — 状态、注册目标、版本和磁盘占用明细
- **主机** — CPU 负载、内存、磁盘，以及每个 Runner 的占用
- 支持 English、日本語、简体中文、한국어（默认英语）
- 可安装为应用（PWA），深色主题

## 截图

### 作业详情

![作业详情](docs/screenshots/job.png)

### 作业列表

![作业列表](docs/screenshots/jobs.png)

### 分析

![分析](docs/screenshots/insights.png)

### Runner 详情

![Runner 详情](docs/screenshots/runner.png)

所有截图均使用虚构的演示数据。

## 快速开始

需要在运行 Runner 的机器上安装 [Bun](https://bun.sh) 1.5 或更高版本。

```sh
git clone https://github.com/Occam-LLC/SelfHostedAdmin.git
cd SelfHostedAdmin
bun install
bun run build
bun run start
```

打开 http://localhost:43110。

| 环境变量       | 默认值               | 说明                         |
| -------------- | -------------------- | ---------------------------- |
| `PORT`         | `43110`              | 监听端口                     |
| `RUNNERS_ROOT` | 用户主目录           | 在其直接子目录中查找 Runner  |
| `DATA_DIR`     | `~/.selfhostedadmin` | 作业日志和缓存结果的保存位置 |

## 工作原理

| 显示内容                    | 数据来源                                  |
| --------------------------- | ----------------------------------------- |
| Runner 名称、注册目标、版本 | `.runner`、`bin/`                         |
| 运行或停止、忙碌或空闲      | `Runner.Listener` / `Runner.Worker` 进程  |
| 作业历史与结果              | 服务的 `stdout.log`                       |
| 当前作业与步骤              | `_diag/Worker_*.log`                      |
| 作业日志                    | `_diag/pages/`（作业运行时复制）          |
| 缓存命中与未命中            | `_diag/pages/`（作业运行时记录）          |
| Runner 磁盘占用             | 对各工作目录执行 `du`（最多每10分钟一次） |

Runner 在写入日志前会屏蔽机密信息，SelfHostedAdmin 从不读取 Runner 的凭据文件。

## 登录时自动启动（macOS）

构建完成后，将以下内容按你的实际路径保存为 `~/Library/LaunchAgents/com.example.selfhostedadmin.plist`，并使用运行 Runner 的同一用户：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.example.selfhostedadmin</string>
  <key>ProgramArguments</key>
  <array><string>/Users/you/.bun/bin/bun</string><string>run</string><string>src/index.ts</string></array>
  <key>WorkingDirectory</key><string>/Users/you/SelfHostedAdmin/backend</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict>
</plist>
```

然后加载：

```sh
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.example.selfhostedadmin.plist
```

## 从其他设备访问

服务器**自身没有身份验证**，并且只监听 `127.0.0.1`。如需远程访问，请将其放在带身份验证的代理之后，例如 Cloudflare Tunnel 加 Cloudflare Access。切勿在没有验证的情况下公开：任何能打开它的人都能看到作业日志。安装为应用需要 HTTPS 或 localhost。

## 限制

- 仅在 macOS 上测试过。只能读取作为 macOS 服务运行的 Runner 的已结束作业，Linux 上的 Runner 和用 `run.sh` 直接启动的 Runner 无法读取。
- 依赖 Runner 的内部日志格式，Runner 更新后可能失效。
- 只有在 SelfHostedAdmin 运行期间执行的作业才会留下日志；日志有缺失时会注明。日志保留30天，总计最多 1 GB。
- 只有 SelfHostedAdmin 运行期间执行的作业才有缓存结果，并且仅支持日志格式与 `actions/cache` 和官方 `setup-*` 相同的 Action。
- 无法看到排队中的作业。
- 尚未实现 Runner 的启动、停止、注册和删除。

## 开发

```sh
bun run dev           # API 在 :43110，支持热更新的界面在 :5173
bun run demo          # 用虚构的 Runner 在 :43111 启动（需先构建）
bun run screenshots   # 用本机 Chrome 重新截图（需先构建）
bun run test
bun run verify        # 格式、lint、类型检查（首次克隆后请先运行 `bun run codegen`）
```

界面文字位于 `frontend/src/i18n/locales/`；`en.ts` 是源文件，缺少键的语言无法通过类型检查。API 文档位于 `/api/docs`；修改 schema 后请运行 `bun run codegen` 并提交 `backend/openapi.json`。设计说明见 [DESIGN.md](./DESIGN.md)。

## 许可证

MIT — [LICENSE](./LICENSE)
