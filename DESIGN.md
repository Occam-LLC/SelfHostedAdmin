# SelfHostedAdmin — v1 design

## Purpose

A web dashboard that installs, watches and removes GitHub self-hosted runners (the official actions/runner) on a single Mac, for individuals and small organizations whose runners live on machines they control — for example a Mac mini at home or in an office.

## Non-goals (v1)

- Autoscaling and ephemeral cloud runners (that is actions-runner-controller / GARM territory)
- Kubernetes
- Replacing or reimplementing the runner itself
- Windows and Linux hosts
- Runners that are set up or changed in a terminal. The UI is the only way; a runner that was set up by hand is taken over once.

## Architecture

One Bun process running on the runner machine:

- **Runner state** — read from local files and processes. Watching works without a connection to GitHub.
- **Runner changes** — registering, removing and reading labels call GitHub's REST API with a GitHub App the user creates from the settings screen, or with a token saved there.
- **Service control** — start / stop / restart of runner services through the runner's own `svc.sh`, which uses launchd.
- **Log access** — tails the live job log in `_diag/pages`. The runner deletes these files after upload, so SelfHostedAdmin keeps its own copy of what it reads.
- **Web UI** — served by the same process (Hono). Listens on localhost only and has no login of its own.

## Code layout

One repository and one production process, split into two Bun workspaces:

- `backend/` — Hono with `@hono/zod-openapi`. `routes` → `usecases` → `services`, with `gateways` (processes, GitHub, the runner's programs, git) and `repositories` (runner files, saved data). Serves the built UI.
- `frontend/` — React, Vite, Vanilla Extract, TanStack Query. Components follow atoms / molecules / organisms / templates / pages.

The API contract is `backend/openapi.json`; the frontend client is generated from it with Orval. There is no database or authentication, and the server listens on 127.0.0.1 only. Changes sent by other websites are refused (`Sec-Fetch-Site`).

Runner state is polled every 3 seconds; job logs are streamed with server-sent events. The server follows every runner's log while a job runs and records:

- the log itself in `DATA_DIR/logs/<job id>/<page>.log`, byte for byte at the same position, so that reading a page again after a restart changes nothing. An empty `complete` file marks a log that was read to its end. Logs are kept for 30 days and up to 1 GB in total.
- the cache lookups in `DATA_DIR/caches.json`, kept for 30 days.

## Managing runners

A runner takes one job at a time. "N jobs in parallel" therefore means N runners that take the same jobs: same address, custom labels and runner group on GitHub. The user chooses the number when adding runners, and changes it by one with − and + on the screen of any of them. − names the runner that goes, never the one whose screen it is: a stopped one first, then an idle one, and the newest of those.

- Runners live in `RUNNERS_DIR/<repository>-<number>`. A number is never reused, because it would mix up two histories. The directory is not hidden, as some build tools skip hidden directories.
- A new runner gets the `PATH` and environment of the runner it was added next to, else of one with the same address, or else of a login shell. It counts as added once GitHub reports it online. When anything fails, everything done for it is undone.
- Before a runner is removed or stopped, its job is waited for. GitHub's registration is deleted first, so that no new job arrives. When GitHub refuses for good, for example because the repository is gone, a runner can be deleted from this machine only.
- A stopped runner stays stopped after a login or reboot (`launchctl disable`).
- The worker logs of a removed runner stay in `DATA_DIR/removed-runners` for 30 days, so its jobs stay visible.
- Every change is an **operation** in `DATA_DIR/operations.json`. It goes on after a restart, and a failed one stays with its reason until it is retried or dismissed.
- Taking over a runner that was set up by hand moves its directory and keeps its registration, name and labels. How far it has come is kept in that directory, so that a restart in the middle does not leave the runner stopped.
- The keys of the GitHub Apps are in `DATA_DIR/github-apps.json` and the GitHub token is in `DATA_DIR/github.json`, both with mode 0600. No response, log or environment of a runner contains them. Jobs run as the same user, though, so a workflow can read the files.
- An update builds `main` in a separate worktree, switches to it once that has worked, and ends the process; launchd starts it again. Runners are services of their own and are not affected.

## Connecting GitHub

The user presses one button, creates a GitHub App on GitHub's page and chooses its repositories there. It uses GitHub's [manifest flow](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest):

1. The settings screen asks the server for a manifest and a one-time `state`, and submits the form to GitHub.
2. GitHub sends the browser back to `/api/github/apps/created` with a code. The server exchanges it for the app's private key and sends the browser on to the choice of repositories. Only the browser has to reach SelfHostedAdmin, so this works on localhost and behind an authenticating proxy.
3. After the choice GitHub sends the browser back to the settings.

- An app is private to its owner, so that nobody else can install it. Each account or organization that has runners gets an app of its own.
- It asks for `administration: write`, and in an organization also for `organization_self_hosted_runners: write`. It has no webhook; the manifest names an inactive one only because GitHub may refuse it without a public address.
- Installation tokens are created when needed, kept in memory only, and replaced before they expire after an hour.
- The app is used where it has access. A saved token is used everywhere else.
- Disconnecting forgets the key. The app itself has to be deleted on GitHub, because the API cannot do that.

## Screens

A collapsible sidebar switches between the six sections and does nothing else. The runners section works like an open folder: one level below it is a link to each registered runner, those of one repository or organization together; their state is on the screens. Each screen answers one question.

| Screen     | URL                  | Question                                              | Content                                                                                              |
| ---------- | -------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Overview   | `/`                  | Is anything wrong, and what is running?               | alerts, running jobs, number of runners by state, last 24 hours                                      |
| Jobs       | `/jobs`              | Which job ran when, and how did it end?               | every job, 25 to a page, filtered by period, result, runner and kind of job                          |
| Job        | `/jobs/:jobId`       | Where is this job, and what happened?                 | steps, caches and log                                                                                |
| Insights   | `/insights`          | Which kinds of job are slow or flaky?                 | statistics per kind of job, jobs over time and by hour                                               |
| Runners    | `/runners`           | Which runners are there, and do they work?            | changes in progress, one line per runner filtered by state                                           |
| New runner | `/runners/new`       | For what should this machine take jobs?               | address, labels, parallel jobs                                                                       |
| Runner     | `/runners/:runnerId` | What is the state, setup and disk use of this runner? | registration, start / stop / restart / delete, parallel jobs, disk use by content, the 5 latest jobs |
| Machine    | `/machine`           | Is the machine the bottleneck?                        | load, memory, disk, disk use per runner                                                              |
| Settings   | `/settings`          | How is SelfHostedAdmin itself set up?                 | language, GitHub connection, version, update and restart                                             |

Rules that keep the screens consistent:

1. Details live in one place: steps, cache keys and logs only on the job's screen.
2. Elsewhere, a job or a runner is one line that links to its own screen.
3. Only the job list shows every job, and it is always paged.
4. A count links to a list with exactly that many rows.
5. Runners are added from the runner list. A runner, and the number of runners like it, is changed only on its own screen.
6. A change that is going on is one line with its phase, next to what it changes.
7. Filters and the page are in the URL. From the second page on, `at` keeps the list as it was when it was opened.

Job history is derived from the service `stdout.log` and joined with worker logs for the workflow and run.

## Data sources and their limits

| Information                         | Source                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| Runner name and registration target | `.runner` in the runner directory                                            |
| Running or stopped                  | presence of a `Runner.Listener` process                                      |
| Labels, runner group, online        | GitHub's API, at most once a minute while nothing is added                   |
| Idle / busy                         | presence of a `Runner.Worker` process under `Runner.Listener`                |
| Job start, end, result              | service `stdout.log`                                                         |
| Repository, run id, steps           | `_diag/Worker_*.log`                                                         |
| Job log                             | `_diag/pages/*.log`                                                          |
| Cache hits and misses               | the wording of `actions/cache` and the `setup-*` actions in the live job log |
| Disk used by runners                | `du` on the directories of each work folder, at most every 10 minutes        |

- `_diag` is an internal, undocumented format. A runner update can break parsing, so each source must fail on its own without taking down the dashboard.
- Steps still to come are not available: the worker log names a step only when it starts.
- The labels next to a job are those its runner has now, not the ones the job asked for. They are kept with the runner, so they stay known without GitHub and after the runner is removed. The labels every runner has are left out; a runner with no other is shown as `self-hosted`.
- Queued jobs are not available.
- Job history and log text start from when SelfHostedAdmin began recording, apart from what the runner's own logs still hold.
- Credential files (`.credentials*`) are never read.

## Open questions

- Multi-machine view: one SelfHostedAdmin per machine, or a read-only aggregator that polls several machines.
