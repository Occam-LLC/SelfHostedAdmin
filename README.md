<p align="center"><img src="frontend/public/icon-192.png" alt="" width="96"></p>

<h1 align="center">SelfHostedAdmin</h1>

<p align="center">
<a href="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml"><img src="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT"></a>
</p>

<p align="center"><b>English</b> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ko.md">한국어</a></p>

A web dashboard that runs the GitHub self-hosted runners on your own Mac: add and remove them without a terminal. GitHub shows whether a runner is online; SelfHostedAdmin shows what it is doing, how it has been doing, and whether the machine can keep up.

![Overview](docs/screenshots/overview.png)

## Features

- **Overview** — alerts (stopped runner, job far slower than usual, failures, full disk), the running jobs with their current step, and the last 24 hours at a glance
- **Jobs** — every job of the last 30 days, 25 to a page, filtered by period, result, runner and kind of job
- **Job** — the steps with result and duration, the caches it hit or missed, and its own **log**, live while the job runs and kept for 30 days
- **Insights** — success rate, median and longest duration and total time per kind of job, and when the runners are busy
- **Runners** — add and remove runners, set how many jobs each runs in parallel, start, stop and restart them; which part of it runs which job, version, and what it keeps on disk
- **Machine** — CPU load, memory, disk, and how much of it each runner takes
- **Settings** — choose the language, connect GitHub, update and restart SelfHostedAdmin
- English, 日本語, 简体中文 and 한국어
- Installable as an app (PWA), dark theme

## Screenshots

### Job

![Job](docs/screenshots/job.png)

### Jobs

![Jobs](docs/screenshots/jobs.png)

### Insights

![Insights](docs/screenshots/insights.png)

### Runners

![Runners](docs/screenshots/runners.png)

### Runner

![Runner](docs/screenshots/runner.png)

All screenshots show made-up demo data.

## Quick start

On the Mac that should run the jobs, paste this into Terminal once. It installs [Bun](https://bun.sh) if needed, and starts SelfHostedAdmin now and at every login. Everything after that happens in the browser.

```sh
curl -fsSL https://raw.githubusercontent.com/Occam-LLC/SelfHostedAdmin/main/install.sh | bash
```

1. Open http://localhost:43110/settings and connect GitHub. The button there opens GitHub with a GitHub App already filled in: create it, choose the repositories, done. Nothing to copy, and nothing that expires. A personal access token works too.
2. On **Runners**, choose **Add a runner**, enter the repository or organization and how many jobs should run in parallel.
3. Change that number, or delete a runner, on the screen of the runner at any time. A runner that has a job finishes it first.

Updates are installed from **Settings** too; runners and their jobs go on meanwhile.

These environment variables change the defaults:

| Variable      | Default                     | Meaning                                                                                                      |
| ------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `PORT`        | `43110`                     | Port to listen on                                                                                            |
| `RUNNERS_DIR` | `~/SelfHostedAdmin-runners` | Where the runners are installed                                                                              |
| `DATA_DIR`    | `~/.selfhostedadmin`        | Where the GitHub App's key or token, logs and cache results of jobs, and records of removed runners are kept |

## How it works

| Shown                            | Read from                                          |
| -------------------------------- | -------------------------------------------------- |
| Labels, connection to GitHub     | GitHub's API                                       |
| Runner name, target, version     | `.runner`, `bin/`                                  |
| Running or stopped, busy or idle | `Runner.Listener` / `Runner.Worker` processes      |
| Job history and results          | the service's `stdout.log`                         |
| Current job and step             | `_diag/Worker_*.log`                               |
| Job log                          | `_diag/pages/`, copied while a job runs            |
| Cache hits and misses            | `_diag/pages/`, recorded while a job runs          |
| Disk used by runners             | `du` on each work folder, at most every 10 minutes |

The runner masks secrets before writing its log, and SelfHostedAdmin never reads the runner's credential files. The private key of the GitHub App, or the token, is stored in a file only your user can read, is used only to call GitHub, and is never shown again. Jobs run as the same user and could read that file, so choose only the repositories that need runners, and run only workflows you trust.

## Access from other devices

The server has **no authentication of its own** and listens on `127.0.0.1` only. To reach it from elsewhere, put it behind a proxy that authenticates, such as Cloudflare Tunnel with Cloudflare Access. Never expose it without one: anyone who can open it can read job logs and change the runners. Installing it as an app requires HTTPS or localhost.

## Limitations

- macOS only. Runners run as services of the user who installed SelfHostedAdmin.
- A runner that takes N jobs at once is registered N times on GitHub, as each registration takes one job at a time. Each has its own work folder on disk. Jobs that share a port or a file outside the work folder can get in each other's way.
- Runners that were set up by hand are taken over with one button; until then their jobs are not shown.
- It relies on the runner's internal log formats, which a runner update can change.
- Logs are recorded only for jobs that run while SelfHostedAdmin is running; a log with a missing part says so. Logs are kept for 30 days, up to 1 GB in total.
- Cache results exist only for jobs that ran while SelfHostedAdmin was running, and only for actions that log them like `actions/cache` and the official `setup-*` actions.
- Queued jobs are not visible.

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
