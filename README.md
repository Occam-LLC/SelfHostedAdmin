<p align="center"><img src="frontend/public/icon-192.png" alt="" width="96"></p>

<h1 align="center">SelfHostedAdmin</h1>

<p align="center">
<a href="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml"><img src="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT"></a>
</p>

<p align="center"><b>English</b> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ko.md">한국어</a></p>

A web dashboard for the GitHub self-hosted runners on your own machine. GitHub shows whether a runner is online; SelfHostedAdmin shows what it is doing, how it has been doing, and whether the machine can keep up. It reads the runner's local files and processes, so it **needs no GitHub token**.

![Overview](docs/screenshots/overview.png)

## Features

- **Overview** — alerts (stopped runner, job far slower than usual, failures, full disk), the running jobs with their current step, and the last 24 hours at a glance
- **Jobs** — every job of the last 30 days, 25 to a page, filtered by period, result, runner and kind of job
- **Job** — the steps with result and duration, the caches it hit or missed, and its own **log**, live while the job runs and kept for 30 days
- **Insights** — success rate, median and longest duration and total time per kind of job, and when the runners are busy
- **Runners** — state, registration target, version, and what each one keeps on disk
- **Machine** — CPU load, memory, disk, and how much of it each runner takes
- English, 日本語, 简体中文 and 한국어
- Installable as an app (PWA), dark theme

## Screenshots

### Job

![Job](docs/screenshots/job.png)

### Jobs

![Jobs](docs/screenshots/jobs.png)

### Insights

![Insights](docs/screenshots/insights.png)

### Runner

![Runner](docs/screenshots/runner.png)

All screenshots show made-up demo data.

## Quick start

Requires [Bun](https://bun.sh) 1.5 or later, on the machine that runs the runners.

```sh
git clone https://github.com/Occam-LLC/SelfHostedAdmin.git
cd SelfHostedAdmin
bun install
bun run build
bun run start
```

Open http://localhost:43110.

| Variable       | Default              | Meaning                                                |
| -------------- | -------------------- | ------------------------------------------------------ |
| `PORT`         | `43110`              | Port to listen on                                      |
| `RUNNERS_ROOT` | your home directory  | Runners are found in the directories directly under it |
| `DATA_DIR`     | `~/.selfhostedadmin` | Where the logs and cache results of jobs are recorded  |

## How it works

| Shown                            | Read from                                          |
| -------------------------------- | -------------------------------------------------- |
| Runner name, target, version     | `.runner`, `bin/`                                  |
| Running or stopped, busy or idle | `Runner.Listener` / `Runner.Worker` processes      |
| Job history and results          | the service's `stdout.log`                         |
| Current job and step             | `_diag/Worker_*.log`                               |
| Job log                          | `_diag/pages/`, copied while a job runs            |
| Cache hits and misses            | `_diag/pages/`, recorded while a job runs          |
| Disk used by runners             | `du` on each work folder, at most every 10 minutes |

The runner masks secrets before writing its log, and SelfHostedAdmin never reads the runner's credential files.

## Run it at login (macOS)

After building, save this as `~/Library/LaunchAgents/com.example.selfhostedadmin.plist` with your own paths, as the same user that runs the runners:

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

Then load it:

```sh
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.example.selfhostedadmin.plist
```

## Access from other devices

The server has **no authentication of its own** and listens on `127.0.0.1` only. To reach it from elsewhere, put it behind a proxy that authenticates, such as Cloudflare Tunnel with Cloudflare Access. Never expose it without one: job logs are visible to anyone who can open it. Installing it as an app requires HTTPS or localhost.

## Limitations

- Tested on macOS. Finished jobs are read only from runners that run as a macOS service, so not on Linux or for runners started with `run.sh`.
- It relies on the runner's internal log formats, which a runner update can change.
- Logs are recorded only for jobs that run while SelfHostedAdmin is running; a log with a missing part says so. Logs are kept for 30 days, up to 1 GB in total.
- Cache results exist only for jobs that ran while SelfHostedAdmin was running, and only for actions that log them like `actions/cache` and the official `setup-*` actions.
- Queued jobs are not visible.
- Starting, stopping, registering and removing runners is not implemented yet.

## Development

```sh
bun run dev           # API on :43110, UI with hot reload on :5173
bun run demo          # dashboard with made-up runners on :43111 (build first)
bun run screenshots   # retake the screenshots with local Chrome (build first)
bun run test
bun run verify        # format, lint, type check (run `bun run codegen` first on a fresh clone)
```

Messages live in `frontend/src/i18n/locales/`; `en.ts` is the source, and the type checker rejects a locale that misses a key. The API is documented at `/api/docs`; after changing a schema, run `bun run codegen` and commit `backend/openapi.json`. The design is described in [DESIGN.md](./DESIGN.md).

## License

MIT — [LICENSE](./LICENSE)
