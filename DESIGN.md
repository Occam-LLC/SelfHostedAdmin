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

Runner state is polled every 3 seconds; job logs are streamed with server-sent events. The log is not stored yet: after a job ends it stays only in pages that were already open. The server follows every runner's log to record its cache lookups in `DATA_DIR/caches.json`, kept for 30 days.

## Screens

A collapsible sidebar switches between the sections and runners. Each screen answers one question.

| Screen   | Question                                    | Content                                                                                                                             |
| -------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Overview | Is anything wrong, and what is running?     | alerts (stopped runner, job far slower than usual, failures, full disk), runner cards with current step and progress, last 24 hours |
| History  | What ran, and what failed?                  | jobs filtered by period and result, linked to GitHub                                                                                |
| Insights | What is slow or flaky, and when is it busy? | per-job statistics, jobs over time and by hour                                                                                      |
| Machine  | Is the machine the bottleneck?              | load, memory, disk, disk used by each work folder, runner installations                                                             |
| Runner   | What is this runner doing?                  | steps and caches of the running job, live log, per-job statistics, history                                                          |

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
| Live job log                        | `_diag/pages/*.log`                                                          |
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
