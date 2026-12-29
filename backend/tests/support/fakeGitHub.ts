import { execFileSync } from "node:child_process";
import { createHash, createVerify, generateKeyPairSync } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { arch, platform } from "node:os";
import { join } from "node:path";

const os = platform() === "darwin" ? "osx" : "linux";
const architecture = arch() === "arm64" ? "arm64" : "x64";
const filename = `actions-runner-${os}-${architecture}-1.0.0.tar.gz`;

// registers with the fake GitHub, and leaves the same files as the real one
const configScript = `#!/bin/bash
labels=""; group=""
while [ $# -gt 0 ]; do
  case $1 in
    --url) url=$2; shift ;;
    --name) name=$2; shift ;;
    --labels) labels=$2; shift ;;
    --runnergroup) group=$2; shift ;;
  esac
  shift
done
id=$(curl -sf --noproxy '*' "$(cat api)/register?token=$ACTIONS_RUNNER_INPUT_TOKEN&url=$url&name=$name&labels=$labels&group=$group") || { echo "registration refused"; exit 1; }
echo "{\\"agentId\\": $id, \\"agentName\\": \\"$name\\", \\"gitHubUrl\\": \\"$url\\"}" > .runner
echo "$PATH" > .path
`;

// stands in for launchd with a process of the same name as the real one
const serviceScript = `#!/bin/bash
name=$(sed 's/.*"agentName": "\\([^"]*\\)".*/\\1/' .runner)
plist="$HOME/Library/LaunchAgents/actions.runner.$name.plist"
stop() { [ -f pid ] && kill $(cat pid); rm -f pid; }
case $1 in
  install)
    [ -d bin/ ] || { echo "Must run from runner root or install is corrupt"; exit 1; }
    mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs/actions.runner.$name"
    echo "<key>WorkingDirectory</key><string>$PWD</string>" > "$plist"
    echo "$plist" > .service ;;
  start)
    [ -f refuse-start ] && { echo "launchd said no"; exit 1; }
    program="$PWD/bin/Runner.Listener"
    (exec -a "$program" sleep 3600) > /dev/null 2>&1 &
    echo $! > pid ;;
  stop) stop ;;
  uninstall) stop; rm -f "$plist" .service ;;
esac
`;

type FakeRunner = {
  /** `owner/repository` or `organization` */
  target: string;
  id: number;
  name: string;
  status: string;
  busy: boolean;
  runner_group_id: number;
  labels: { name: string; type: string }[];
};

/** Builds the files of a runner package in `directory`. */
export function writeRunnerFiles(directory: string, apiUrl: string) {
  mkdirSync(join(directory, "bin"), { recursive: true });
  writeFileSync(join(directory, "api"), apiUrl);
  for (const [name, script] of [
    ["config.sh", configScript],
    ["svc.sh", serviceScript],
  ] as const) {
    writeFileSync(join(directory, name), script);
    chmodSync(join(directory, name), 0o755);
  }
}

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

/** Whether a request is signed by the app 7 the way GitHub asks for. */
function isSignedByApp(authorization: string | undefined) {
  const [header = "", claims = "", signature = ""] =
    authorization?.replace("Bearer ", "").split(".") ?? [];
  const verifier = createVerify("sha256").update(`${header}.${claims}`);
  if (!verifier.verify(publicKey, signature, "base64url")) return false;
  const { iss, iat, exp } = JSON.parse(Buffer.from(claims, "base64url").toString());
  const now = Date.now() / 1000;
  return iss === "7" && iat <= now && exp > now && exp <= now + 600;
}

/**
 * Starts a GitHub that knows some repositories and the token `good`.
 * The code `new-app` stands for a GitHub App the user has just created for the first owner.
 */
export async function startFakeGitHub(root: string, targets = ["owner/repo"]) {
  const state = {
    runners: [] as FakeRunner[],
    online: true,
    checksum: undefined as string | undefined,
    /** The status of every answer about runners, or 0 for the right ones. */
    failure: 0,
    requests: [] as string[],
    /** The repositories the GitHub App is installed for. */
    installed: [] as string[],
    /** Whether the owner still has the GitHub App. */
    hasApp: true,
    /** Whether the token may not read which organizations its user is in. */
    hidesOrganizations: false,
  };
  const owner = targets[0]?.split("/")[0] ?? "";
  let nextId = 1;
  const register = (target: string, name: string, labels: string[], group = 1) => {
    const runner: FakeRunner = {
      target,
      id: nextId++,
      name,
      status: state.online ? "online" : "offline",
      busy: false,
      runner_group_id: group,
      labels: [
        ...["self-hosted", "macOS", "ARM64"].map((label) => ({ name: label, type: "read-only" })),
        ...labels.map((label) => ({ name: label, type: "custom" })),
      ],
    };
    state.runners.push(runner);
    return runner;
  };

  const files = join(root, "package");
  const archive = join(root, filename);

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    const send = (status: number, body?: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(body === undefined ? undefined : JSON.stringify(body));
    };
    state.requests.push(`${request.method} ${url.pathname}`);
    if (url.pathname === "/package") return response.end(readFileSync(archive));
    if (url.pathname === "/register") {
      if (url.searchParams.get("token") !== "registration") return send(404);
      const target = (url.searchParams.get("url") ?? "").replace("https://github.com/", "");
      const group = url.searchParams.get("group") === "builders" ? 5 : 1;
      const labels = url.searchParams.get("labels")?.split(",").filter(Boolean) ?? [];
      return send(200, register(target, url.searchParams.get("name") ?? "", labels, group).id);
    }
    if (url.pathname === `/users/${owner}`) {
      return send(200, { login: owner, type: "Organization" });
    }
    if (url.pathname === "/users/octocat") {
      return send(200, { login: "octocat", type: "User" });
    }
    if (url.pathname.startsWith("/users/")) return send(404, { message: "Not Found" });
    if (url.pathname === "/app-manifests/new-app/conversions") {
      const pem = privateKey.export({ type: "pkcs1", format: "pem" });
      const account = { login: owner, type: "Organization" };
      return send(201, { id: 7, slug: "selfhostedadmin-test", pem, owner: account });
    }
    if (url.pathname.startsWith("/app") || url.pathname.endsWith("/installation")) {
      if (!state.hasApp || !isSignedByApp(request.headers.authorization)) {
        return send(401, { message: "A JSON web token could not be decoded" });
      }
      const html_url = `https://github.com/organizations/${owner}/settings/installations/70`;
      const installation = { id: 70, html_url, suspended_at: null };
      if (url.pathname === "/app/installations") {
        return send(200, state.installed.length ? [installation] : []);
      }
      if (url.pathname === "/app/installations/70/access_tokens") {
        const expires_at = new Date(Date.now() + 3600_000).toISOString();
        return send(201, { token: "installation", expires_at });
      }
      const isCovered = state.installed.some(
        (item) => url.pathname === `/repos/${item}/installation`,
      );
      return isCovered ? send(200, installation) : send(404, { message: "Not Found" });
    }
    const isApp = request.headers.authorization === "Bearer installation" && state.hasApp;
    if (isApp && url.pathname === "/installation/repositories") {
      const repositories = state.installed.map((item) => ({
        html_url: `https://github.com/${item}`,
      }));
      return send(200, { total_count: repositories.length, repositories });
    }
    // like the real one, which knows no user behind the token of an app
    if (isApp && url.pathname.startsWith("/user")) return send(403, { message: "Forbidden" });
    if (!isApp && request.headers.authorization !== "Bearer good") {
      return send(401, { message: "Bad credentials" });
    }
    if (url.pathname === "/user") return send(200, { login: "octocat" });
    if (url.pathname === "/user/memberships/orgs") {
      if (state.hidesOrganizations) return send(403, { message: "Resource not accessible" });
      return send(200, [
        { role: "admin", organization: { login: owner } },
        { role: "member", organization: { login: "elsewhere" } },
      ]);
    }
    if (url.pathname === "/user/repos") {
      return send(200, [
        ...targets.map((target) => ({
          html_url: `https://github.com/${target}`,
          permissions: { admin: true },
        })),
        { html_url: "https://github.com/owner/other", permissions: { admin: false } },
      ]);
    }
    if (state.failure) return send(state.failure, { message: "Failure" });
    const pathOf = (item: string) => `/${item.includes("/") ? "repos" : "orgs"}/${item}`;
    const target = targets.find((item) => url.pathname.startsWith(`${pathOf(item)}/`));
    if (!target) return send(404, { message: "Not Found" });
    const base = `${pathOf(target)}/actions/runners`;
    if (url.pathname === `${pathOf(target)}/actions/runner-groups/5`) {
      return send(200, { name: "builders" });
    }
    if (url.pathname === base) {
      return send(200, { runners: state.runners.filter((item) => item.target === target) });
    }
    if (url.pathname === `${base}/registration-token`) return send(201, { token: "registration" });
    if (url.pathname === `${base}/downloads`) {
      return send(200, [
        {
          os,
          architecture,
          filename,
          download_url: `${address}/package`,
          sha256_checksum: state.checksum,
        },
      ]);
    }
    const id = Number(url.pathname.slice(base.length + 1));
    if (request.method === "DELETE" && url.pathname.startsWith(`${base}/`) && id) {
      const runner = state.runners.find((item) => item.id === id);
      if (runner?.busy) return send(422, { message: "Runner is busy" });
      state.runners = state.runners.filter((item) => item.id !== id);
      return send(runner ? 204 : 404);
    }
    return send(404, { message: "Not Found" });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  const address = `http://127.0.0.1:${port}`;

  writeRunnerFiles(files, address);
  execFileSync("tar", ["czf", archive, "-C", files, "."]);
  state.checksum = createHash("sha256").update(readFileSync(archive)).digest("hex");

  return { address, state, register, close: () => server.close() };
}
