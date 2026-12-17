import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { defineSpecification } from "@agentxm/specification-metadata";
import { Keys } from "@agentxm/test-support/key-steps";
import { ptyIsSupported } from "@agentxm/test-support/pty";
import { runCliUnderPty } from "./pty.js";
import { initRegistryWorkspace, publishExtension } from "./test-support/registry-workspace.js";
import { runCli } from "./utils.js";

export const specification = defineSpecification({
  requirement: "cli/migrate/review-deprecated-extensions",
  title: "Review deprecated extensions together during update or migration",
  statement:
    "Interactive migration shall offer one editable review of replacements, removals and retained installations with visible review and cancellation keys on narrow terminals followed by confirmation, also offered after a successful interactive extension update with deprecation warnings, while unattended updates keep deprecated installations and workspace migration requires explicit --all to apply the recommendations or --preview to inspect them.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "safe-repetition", "machine-automation"],
  boundary: "process",
  boundaryRationale:
    "The built CLI reads a local Registry and writes a real workspace. Interactive examples exercise terminal input on macOS and Linux.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const source = "@test/skills/old-review";
const replacement = "@test/skills/new-review";

const fixture = async () => {
  const registry = createTempDir();
  const workspace = createTempDir();
  const home = createTempDir();
  cleanups.push(registry.cleanup, workspace.cleanup, home.cleanup);
  const cwd = workspace.path;
  const location = `file://${registry.path}`;
  for (const name of ["old-review", "new-review"]) {
    await publishExtension({ registryLocation: location, owner: "@test", plural: "skills", name });
  }
  await initRegistryWorkspace({ path: cwd, location, owner: "@test", minimumReleaseAge: "0s" });
  const installed = await runCli(["install", source], { cwd });
  expect(installed.exitCode, installed.stderr).toBe(0);
  const indexPath = path.join(
    registry.path,
    "extensions",
    "@test",
    "skills",
    "old-review",
    "index.json",
  );
  const index = fs.readFileSync(indexPath, "utf8");
  fs.writeFileSync(
    indexPath,
    index.replace(
      '"deprecation":null',
      `"deprecation":${JSON.stringify({
        deprecatedAt: "2026-09-25T00:00:00.000Z",
        reason: "superseded",
        replacement: { status: "available", fqn: replacement },
      })}`,
    ),
  );
  return {
    cwd,
    home: home.path,
    columns: 100,
    rows: 30,
    env: { AXM_NO_UPDATE_CHECK: "1" },
    settings: () => fs.readFileSync(path.join(cwd, "axm.json"), "utf8"),
  };
};

it("leaves unattended updates alone and previews the same successor that --all installs", async () => {
  const { cwd, settings } = await fixture();
  const update = await runCli(["update", "--non-interactive"], { cwd });
  expect(update.exitCode, update.stderr).toBe(0);
  expect(update.stderr).not.toContain("Review deprecated extensions?");
  const before = settings();
  expect(before).toContain(source);
  const missing = await runCli(["migrate", "--json"], { cwd });
  expect(missing.exitCode).not.toBe(0);
  expect(missing.stdout).toContain("--all");
  const preview = await runCli(["migrate", "--preview", "--json"], { cwd });
  expect(preview.exitCode, preview.stdout).toBe(0);
  expect(JSON.parse(preview.stdout)).toMatchObject({
    outcome: "previewed",
    result: { planDescription: expect.stringContaining(replacement) },
  });
  expect(settings()).toBe(before);
  const apply = await runCli(["migrate", "--all", "--non-interactive", "--json"], { cwd });
  expect(apply.exitCode, apply.stdout).toBe(0);
  expect(JSON.parse(apply.stdout)).toMatchObject({ outcome: "applied" });
  expect(settings()).toContain(replacement);
  expect(settings()).not.toContain(source);
  const repeat = await runCli(["migrate", "--all", "--json"], { cwd });
  expect(JSON.parse(repeat.stdout)).toMatchObject({ outcome: "no-op" });
});

it.skipIf(!ptyIsSupported)(
  "offers review after update and honors removal instead of replacement",
  async () => {
    const workspace = await fixture();
    const result = await runCliUnderPty(["update"], {
      ...workspace,
      actions: [
        { awaiting: "Review deprecated extensions?" },
        { send: "y" },
        { awaiting: "Enter review" },
        { send: Keys.right.sequence },
        { awaiting: "remove " },
        { send: Keys.enter.sequence },
        { awaiting: "Apply changes?" },
        { send: "y" },
      ],
    });
    expect(result.exitCode, result.transcript).toBe(0);
    expect(result.transcript).toContain(`Remove ${source}`);
    expect(workspace.settings()).not.toContain(source);
    expect(workspace.settings()).not.toContain(replacement);
  },
);

it.skipIf(!ptyIsSupported)("declines a standalone review by default", async () => {
  const workspace = await fixture();
  const before = workspace.settings();
  const result = await runCliUnderPty(["migrate"], {
    ...workspace,
    columns: 40,
    actions: [
      { awaiting: "Esc cancel" },
      { send: Keys.enter.sequence },
      { awaiting: "Apply changes?" },
      { send: Keys.enter.sequence },
    ],
  });
  expect(result.actions[2]?.matched, result.transcript).toBe(true);
  expect(result.transcript).toContain("Enter review");
  expect(result.transcript).toContain(replacement);
  expect(workspace.settings()).toBe(before);
});
