# SelfHostedAdmin — v1 design

## Purpose

A web dashboard that manages existing GitHub self-hosted runner installations (the official actions/runner) on a single machine, for individuals and small organizations whose runners live on machines they control — for example a Mac mini at home or in an office.

## Non-goals (v1)

- Autoscaling and ephemeral cloud runners (that is actions-runner-controller / GARM territory)
- Kubernetes
- Replacing or reimplementing the runner itself
- Windows hosts (Linux and macOS first)

## Architecture

One Bun process running on the runner machine:

- **Runner state** — reads only local files and processes. No GitHub API calls and no token.
- **Service control** — start / stop / restart of runner services through the OS service manager: launchd (`launchctl`) on macOS, systemd (`systemctl`) on Linux.
- **Log access** — tails the live job log in `_diag/pages`. The runner deletes these files after upload, so SelfHostedAdmin keeps its own copy of what it reads.
- **Web UI** — served by the same process (Hono). Binds to localhost by default; access from other machines is opt-in and token-protected.

## Code layout

One repository and one production process, split into two Bun workspaces:

- `backend/` — Hono with `@hono/zod-openapi`. `routes` → `usecases` → `services`, with `gateways` (processes, service manager) and `repositories` (runner files). Serves the built UI.
- `frontend/` — React, Vite, Vanilla Extract, TanStack Query. Components follow atoms / molecules / organisms / templates / pages.

The API contract is `backend/openapi.json`; the frontend client is generated from it with Orval. There is no database or authentication, and the server listens on 127.0.0.1 only. Opt-in access from other machines is not implemented.

Runner state is polled every 3 seconds; job logs are streamed with server-sent events. The server follows every runner's log while a job runs and records:

- the log itself in `DATA_DIR/logs/<job id>/<page>.log`, byte for byte at the same position, so that reading a page again after a restart changes nothing. An empty `complete` file marks a log that was read to its end. Logs are kept for 30 days and up to 1 GB in total.
- the cache lookups in `DATA_DIR/caches.json`, kept for 30 days.

## Screens

A collapsible sidebar switches between the five sections. The language is chosen at its foot, apart from them. Each screen answers one question.

| Screen   | URL                  | Question                                              | Content                                                                     |
| -------- | -------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| Overview | `/`                  | Is anything wrong, and what is running?               | alerts, running jobs, number of runners by state, last 24 hours             |
| Jobs     | `/jobs`              | Which job ran when, and how did it end?               | every job, 25 to a page, filtered by period, result, runner and kind of job |
| Job      | `/jobs/:jobId`       | Where is this job, and what happened?                 | steps, caches and log                                                       |
| Insights | `/insights`          | Which kinds of job are slow or flaky?                 | statistics per kind of job, jobs over time and by hour                      |
| Runners  | `/runners`           | Which runners are there, and do they work?            | one line per runner, filtered by state                                      |
| Runner   | `/runners/:runnerId` | What is the state, setup and disk use of this runner? | registration, disk use by content, the 5 latest jobs                        |
| Machine  | `/machine`           | Is the machine the bottleneck?                        | load, memory, disk, disk use per runner                                     |

Rules that keep the screens consistent:

1. Details live in one place: steps, cache keys and logs only on the job's screen.
2. Elsewhere, a job or a runner is one line that links to its own screen.
3. Only the job list shows every job, and it is always paged.
4. A count links to a list with exactly that many rows.
5. Filters and the page are in the URL. From the second page on, `at` keeps the list as it was when it was opened.

Job history is derived from the service `stdout.log` (launchd only so far) and joined with worker logs for the workflow and run.

Not built yet: start / stop / restart, registration and removal.

## Data sources and their limits

| Information                         | Source                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| Runner name and registration target | `.runner` in the runner directory                                            |
| Service state                       | `launchctl` / `systemctl`                                                    |
| Idle / busy                         | presence of a `Runner.Worker` process under `Runner.Listener`                |
| Job start, end, result              | service `stdout.log` (macOS); journal (Linux, not yet verified)              |
| Repository, run id, steps           | `_diag/Worker_*.log`                                                         |
| Job log                             | `_diag/pages/*.log`                                                          |
| Cache hits and misses               | the wording of `actions/cache` and the `setup-*` actions in the live job log |
| Disk used by runners                | `du` on the directories of each work folder, at most every 10 minutes        |

- `_diag` is an internal, undocumented format. A runner update can break parsing, so each source must fail on its own without taking down the dashboard.
- Steps still to come are not available: the worker log names a step only when it starts.
- Queued jobs and GitHub's own online/offline view are not available.
- Job history and log text start from when SelfHostedAdmin began recording, apart from what the runner's own logs still hold.
- Credential files (`.credentials*`) are never read.

## Open questions

- Multi-machine view: one SelfHostedAdmin per machine, or a read-only aggregator that polls several machines.
- How removal and registration work without a token (both need a token from GitHub that the user pastes in).
