# SelfHostedAdmin

A web admin dashboard for GitHub self-hosted runners.

GitHub's built-in runner management is a single settings page: you can see whether a runner is online, and that is about it. SelfHostedAdmin runs on the runner machine itself and gives you a real dashboard for the runners you operate:

- Runner status at a glance: online / offline, busy / idle, current job
- Job history and live step logs
- Service control for the runner (start / stop / restart) via launchd on macOS and systemd on Linux
- Runner registration and removal without memorizing `config.sh` flags

SelfHostedAdmin manages the official `actions/runner` installation in place. It does not replace the runner.

## Status

Early development. The design for v1 is in [DESIGN.md](./DESIGN.md).

## Quick start

Requires [Bun](https://bun.sh).

```sh
bun install
bun run dev
```

Then open http://localhost:43110.

## License

MIT — see [LICENSE](./LICENSE).
