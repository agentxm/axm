import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import { afterEach, expect, it } from "vitest";
import { createTempDir } from "@agentxm/e2e-utils";

import { Keys } from "@agentxm/test-support/key-steps";
import { ptyIsSupported } from "@agentxm/test-support/pty";
import { runCliUnderPty } from "./pty.js";
import { initRegistryWorkspace, publishExtension } from "./test-support/registry-workspace.js";
import { runCli } from "./utils.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const source = "@test/skills/old-review";
const replacement = "@test/skills/new-review";

const fixture = async (obsolete = false) => {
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
  const index = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))(
    JSON.parse(fs.readFileSync(indexPath, "utf8")),
  );
  const publishGuidance = (message: string) => {
    const at = "2026-09-25T00:00:00.000Z";
    fs.writeFileSync(
      indexPath,
      JSON.stringify({
        ...index,
        archival: obsolete ? { archivedAt: at, message: "Publication closed." } : null,
        deprecation: {
          deprecatedAt: at,
          ...(obsolete
            ? { reason: "obsolete", message }
            : {
                reason: "superseded",
                replacement: { status: "available", fqn: replacement },
              }),
        },
      }),
    );
  };
  publishGuidance("Retired by the publisher.");
  return {
    publishGuidance,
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
        { awaiting: "Enter review" },
        { send: Keys.right.sequence },
        { awaiting: "remove " },
        { send: Keys.enter.sequence },
        { awaiting: "Remove this extension?" },
        { send: "y" },
      ],
    });
    expect(result.exitCode, result.transcript).toBe(0);
    expect(result.transcript).toContain(`Remove ${source}`);
    expect(result.transcript).not.toMatch(/Review deprecated extensions\?| Move/u);
    const review = result.transcript
      .split("Ready to migrate")
      .at(-1)
      ?.split("Remove this extension?")[0];
    expect(review).toContain(source);
    expect(review).toMatch(/skills\/old-review\s+remove/u);
    expect(review).not.toMatch(
      /1 warning|native runtime path selection|planned location|Confirm the selected replacements/u,
    );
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
  expect(result.transcript).toContain("Cancelled");
  expect(result.transcript).not.toContain("Native result requires observation");
  expect(workspace.settings()).toBe(before);
});

it.skipIf(!ptyIsSupported)(
  "remembers a declined removal until guidance changes, without hiding explicit review",
  async () => {
    const workspace = await fixture(true);
    const question = "Remove this extension?";
    const decline = await runCliUnderPty(["update"], {
      ...workspace,
      actions: [{ awaiting: question }, { send: Keys.enter.sequence }],
    });
    expect(decline.exitCode, decline.transcript).toBe(0);
    expect(decline.transcript).toContain(source + ", obsolete, archived");
    expect(decline.transcript).not.toMatch(
      /Enter review|Publication closed|Retired by the publisher|1 archived extension/u,
    );
    expect(decline.transcript).toContain("Update complete. Kept 1 deprecated extension");
    expect(workspace.settings()).toContain(source);
    const repeat = await runCliUnderPty(["update"], { ...workspace, actions: [] });
    expect(repeat.transcript).toContain("previously reviewed deprecation");
    expect(repeat.transcript).not.toContain(question);
    const explicit = await runCliUnderPty(["migrate"], {
      ...workspace,
      actions: [{ awaiting: question }, { send: "n" }],
    });
    expect(explicit.transcript).toContain(question);
    workspace.publishGuidance("New guidance.");
    const changed = await runCliUnderPty(["update", "--verbose"], {
      ...workspace,
      actions: [{ awaiting: question }, { send: "y" }],
    });
    expect(changed.exitCode, changed.transcript).toBe(0);
    expect(changed.transcript).toContain("New guidance.");
    expect(changed.transcript).toContain("Publication closed.");
    expect(workspace.settings()).not.toContain(source);
  },
);

it.skipIf(!ptyIsSupported)(
  "keeps a cancelled choice open and remembers an explicit Keep",
  async () => {
    const workspace = await fixture();
    const cancel = await runCliUnderPty(["update"], {
      ...workspace,
      actions: [{ awaiting: "Esc cancel" }, { send: Keys.escape.sequence }],
    });
    expect(cancel.transcript).toContain("Update complete. Migration cancelled.");
    const keep = await runCliUnderPty(["update"], {
      ...workspace,
      actions: [
        { awaiting: "Enter review" },
        { send: Keys.left.sequence },
        { awaiting: "keep " },
        { send: Keys.enter.sequence },
      ],
    });
    expect(keep.transcript).toContain("Update complete. Kept 1 deprecated extension.");
    const repeat = await runCliUnderPty(["update"], { ...workspace, actions: [] });
    expect(repeat.transcript).toContain("previously reviewed deprecation");
    expect(repeat.transcript).not.toContain("Enter review");
    expect(workspace.settings()).toContain(source);
    expect(workspace.settings()).not.toContain(replacement);
  },
);
