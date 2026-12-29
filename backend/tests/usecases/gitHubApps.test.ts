import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startFakeGitHub } from "../support/fakeGitHub";

let home: string;
let gitHub: Awaited<ReturnType<typeof startFakeGitHub>>;

async function call(method: string, path: string, body?: object) {
  const { api } = await import("../../src/routes");
  return api.request(path, {
    method,
    ...(body && {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  });
}
const readStatus = async () =>
  (await (await call("GET", "/api/github")).json()) as {
    apps: object[];
    targets: { gitHubUrl: string; error: { code: string } | null }[];
  };
const origin = "https://runners.example.com";

/** Goes as far as GitHub's page that creates the app. */
async function start(owner: string) {
  const response = await call("POST", "/api/github/apps", { owner, origin });
  expect(response.status).toBe(200);
  const { action, manifest } = (await response.json()) as { action: string; manifest: string };
  const url = new URL(action);
  return {
    page: url.origin + url.pathname,
    state: url.searchParams.get("state")!,
    manifest: JSON.parse(manifest),
  };
}
const finish = async (code: string, state: string) =>
  (await call("GET", `/api/github/apps/created?code=${code}&state=${state}`)).headers.get(
    "Location",
  );

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "home-"));
  gitHub = await startFakeGitHub(home, ["owner/repo", "owner/second"]);
  vi.stubEnv("HOME", home);
  vi.stubEnv("DATA_DIR", join(home, "data"));
  vi.stubEnv("RUNNERS_DIR", join(home, "runners"));
  vi.stubEnv("GITHUB_API_URL", gitHub.address);
  for (const [index, name] of ["repo", "second"].entries()) {
    await mkdir(join(home, "runners", name), { recursive: true });
    await writeFile(
      join(home, "runners", name, ".runner"),
      JSON.stringify({
        agentId: index + 1,
        agentName: name,
        gitHubUrl: `https://github.com/owner/${name}`,
      }),
    );
  }
});

afterAll(async () => {
  gitHub.close();
  vi.unstubAllEnvs();
  await rm(home, { recursive: true });
});

// each test goes on with the connection the one before it left
describe("connecting with a GitHub App", () => {
  it("asks GitHub for what runners need, and for nothing more", async () => {
    const organization = await start("owner");
    expect(organization.page).toBe("https://github.com/organizations/owner/settings/apps/new");
    expect(organization.manifest).toMatchObject({
      redirect_url: `${origin}/api/github/apps/created`,
      setup_url: `${origin}/settings`,
      public: false,
      hook_attributes: { active: false },
    });
    expect(organization.manifest.default_permissions).toEqual({
      administration: "write",
      organization_self_hosted_runners: "write",
    });
    // GitHub refuses longer names
    expect(organization.manifest.name.length).toBeLessThanOrEqual(34);

    const personal = await start("octocat");
    expect(personal.page).toBe("https://github.com/settings/apps/new");
    expect(personal.manifest.default_permissions).toEqual({ administration: "write" });
  });

  it("refuses an account that does not exist, and an address that is none", async () => {
    const unknown = await call("POST", "/api/github/apps", { owner: "nobody", origin });
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
    const script = { owner: "owner", origin: "javascript:alert(1)" };
    expect((await call("POST", "/api/github/apps", script)).status).toBe(400);
  });

  it("saves no app that was not asked for here", async () => {
    expect(await finish("new-app", "made-up")).toBe("/settings?gitHubAppError=TIMEOUT");
    const { state } = await start("owner");
    expect(await finish("unknown", state)).toMatch("/settings?gitHubAppError=");
    // a state works once
    expect(await finish("new-app", state)).toBe("/settings?gitHubAppError=TIMEOUT");
    expect((await readStatus()).apps).toEqual([]);
  });

  it("goes on to the choice of repositories, and keeps the key to itself", async () => {
    const { state } = await start("owner");
    expect(await finish("new-app", state)).toBe(
      "https://github.com/apps/selfhostedadmin-test/installations/new",
    );
    const status = await readStatus();
    expect(status.apps).toEqual([
      {
        id: 7,
        owner: "owner",
        repositoriesUrl: "https://github.com/apps/selfhostedadmin-test/installations/new",
        settingsUrl: "https://github.com/organizations/owner/settings/apps/selfhostedadmin-test",
        isInstalled: false,
        error: null,
      },
    ]);
    expect(status.targets.map(({ error }) => error?.code)).toEqual(["NOT_FOUND", "NOT_FOUND"]);
    const file = join(home, "data/github-apps.json");
    expect(await readFile(file, "utf8")).toContain("PRIVATE KEY");
    expect((await stat(file)).mode & 0o777).toBe(0o600);
  });

  it("changes runners of the chosen repositories only", async () => {
    gitHub.state.installed = ["owner/repo"];
    const status = await readStatus();
    expect(status.apps).toMatchObject([
      {
        isInstalled: true,
        repositoriesUrl: "https://github.com/organizations/owner/settings/installations/70",
      },
    ]);
    expect(status.targets).toMatchObject([
      { gitHubUrl: "https://github.com/owner/repo", error: null },
      { gitHubUrl: "https://github.com/owner/second", error: { code: "NOT_FOUND" } },
    ]);
    const addresses = await call("GET", "/api/github/addresses");
    expect(await addresses.json()).toEqual({
      addresses: ["https://github.com/owner", "https://github.com/owner/repo"],
    });
    const management = await call("GET", "/api/runner-management");
    expect(await management.json()).toMatchObject({ isConnected: true });
  });

  it("uses one installation token until it is about to expire", async () => {
    const { listRegisteredRunners } = await import("../../src/gateways/gitHub");
    const count = () =>
      gitHub.state.requests.filter((item) => item.endsWith("/access_tokens")).length;
    const before = count();
    await listRegisteredRunners("https://github.com/owner/repo");
    expect(count()).toBe(before);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 56 * 60_000 });
    // the fake GitHub has the same clock
    await listRegisteredRunners("https://github.com/owner/repo");
    vi.useRealTimers();
    expect(count()).toBe(before + 1);
  });

  it("falls back to the token where the app has no access", async () => {
    await call("PUT", "/api/github", { token: "good" });
    expect((await readStatus()).targets.map(({ error }) => error)).toEqual([null, null]);
    const addresses = await call("GET", "/api/github/addresses");
    expect(await addresses.json()).toEqual({
      addresses: [
        "https://github.com/owner",
        "https://github.com/owner/repo",
        "https://github.com/owner/second",
      ],
    });
    await call("DELETE", "/api/github");
  });

  it("offers the repositories even when the token may not read the organizations", async () => {
    gitHub.state.hidesOrganizations = true;
    const { listAddresses } = await import("../../src/gateways/gitHub");
    await call("PUT", "/api/github", { token: "good" });
    gitHub.state.installed = [];
    expect(await listAddresses()).toEqual([
      "https://github.com/owner/repo",
      "https://github.com/owner/second",
    ]);
    gitHub.state.installed = ["owner/repo"];
    await call("DELETE", "/api/github");
  });

  it("says so when the app was deleted on GitHub", async () => {
    gitHub.state.hasApp = false;
    // the first request finds out that the token is dead
    await readStatus();
    const status = await readStatus();
    expect(status.apps).toMatchObject([{ isInstalled: false, error: { code: "FORBIDDEN" } }]);
    expect(status.targets.map(({ error }) => error?.code)).toEqual(["FORBIDDEN", "FORBIDDEN"]);
    expect((await call("GET", "/api/github/addresses")).status).toBe(400);
    gitHub.state.hasApp = true;
  });

  it("forgets the app", async () => {
    expect((await call("DELETE", "/api/github/apps/7")).status).toBe(204);
    const status = await readStatus();
    expect(status.apps).toEqual([]);
    expect(status.targets.map(({ error }) => error?.code)).toEqual([
      "NOT_CONNECTED",
      "NOT_CONNECTED",
    ]);
  });
});
