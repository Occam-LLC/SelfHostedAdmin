import { afterEach, beforeEach, expect, it, vi } from "vitest";

const release = vi.hoisted(() => ({
  isRestartable: vi.fn(() => true),
  readCurrentCommit: async () => ({ id: "aaa", committedAt: "2026-01-01T00:00:00Z", title: "Old" }),
  fetchNewCommits: vi.fn(),
  installUpdate: vi.fn(),
}));
vi.mock("../../src/gateways/appRelease", () => release);
const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);

async function call(method: string, path: string) {
  const { api } = await import("../../src/routes");
  return api.request(`/api/app${path}`, { method });
}
const status = async () => (await call("GET", "")).json();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  release.isRestartable.mockReturnValue(true);
  exit.mockClear();
});
afterEach(() => vi.useRealTimers());

it("lists the changes that are not installed yet, or says why it cannot", async () => {
  const commit = { id: "bbb", committedAt: "2026-01-02T00:00:00Z", title: "New" };
  release.fetchNewCommits.mockResolvedValueOnce([commit]);
  expect(await (await call("GET", "/updates")).json()).toEqual({ commits: [commit] });

  release.fetchNewCommits.mockRejectedValueOnce(new Error("offline"));
  const failed = await call("GET", "/updates");
  expect(failed.status).toBe(400);
  expect(await failed.json()).toMatchObject({ error: { detail: "offline" } });
});

it("changes nothing when nobody would start the service again", async () => {
  release.isRestartable.mockReturnValue(false);
  expect((await call("POST", "/update")).status).toBe(409);
  expect((await call("POST", "/restart")).status).toBe(409);
  vi.runAllTimers();
  expect(release.installUpdate).not.toHaveBeenCalled();
  expect(exit).not.toHaveBeenCalled();
});

it("keeps running and shows the reason when an update fails", async () => {
  release.installUpdate.mockRejectedValueOnce(new Error("does not build"));
  expect((await call("POST", "/update")).status).toBe(202);
  await vi.waitFor(async () =>
    expect(await status()).toMatchObject({ isUpdating: false, updateError: "does not build" }),
  );
  vi.runAllTimers();
  expect(exit).not.toHaveBeenCalled();
});

it("restarts on request", async () => {
  expect((await call("POST", "/restart")).status).toBe(202);
  vi.runAllTimers();
  expect(exit).toHaveBeenCalledOnce();
});

it("installs an update once, then restarts", async () => {
  let finish = () => {};
  release.installUpdate.mockClear();
  release.installUpdate.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  await call("POST", "/update");
  await call("POST", "/update");
  expect(release.installUpdate).toHaveBeenCalledOnce();
  expect(await status()).toMatchObject({ isUpdating: true, updateError: null });
  // a restart now would leave a half-installed version behind
  expect((await call("POST", "/restart")).status).toBe(409);
  finish();
  await vi.waitFor(() => {
    vi.runAllTimers();
    expect(exit).toHaveBeenCalledOnce();
  });
});
