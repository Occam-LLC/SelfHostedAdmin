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

- **GitHub API client** — runner status, current and past jobs, labels. Authenticates with a personal access token or a GitHub App.
- **Service control** — start / stop / restart of runner services through the OS service manager: launchd (`launchctl`) on macOS, systemd (`systemctl`) on Linux.
- **Log access** — reads the runner's `_diag` logs and job output where available.
- **Web UI** — served by the same process (Hono). Binds to localhost by default; access from other machines is opt-in and token-protected.

## Screens

1. **Dashboard** — one card per runner: name, OS, labels, online/busy state, current job with elapsed time.
2. **Runner detail** — registration info, service state, recent jobs, log viewer, start/stop/restart and remove actions.
3. **Settings** — GitHub connection (token or GitHub App), runner directories registered on this machine.

## Data sources and their limits

- Runner busy/idle and current job come from the GitHub API (repository, organization, or enterprise scope, depending on how the runner is registered).
- Service state and logs are local to the machine, which is why SelfHostedAdmin runs on the runner machine rather than as a hosted service.

## Open questions

- Default authentication: PAT (simple) vs GitHub App (fine-grained, more setup).
- Multi-machine view: one SelfHostedAdmin per machine, or a read-only aggregator that polls several machines.
