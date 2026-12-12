import { withGitFixture } from "./test-support/git-fixture.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { startHttpRegistry } from "@agentxm/client-e2e-utils/http-registry";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "./utils.js";
import { initRegistryWorkspace, publishExtension } from "./test-support/registry-workspace.js";

export const specification = defineSpecification({
  requirement: "cli/acquires-content-before-workspace-transition",
  title: "A workspace transition never waits for remote package bytes",
  statement:
    "For an install or configured sync, AXM shall acquire remote package content before holding the workspace transition, so no Registry archive or Git fetch request occurs while that transition is held.",
  class: "functional",
  role: "supporting",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundary: "process",
  boundaryRationale:
    "The real CLI process and controlled Registry and Git transports make each remote request and the on-disk workspace lock observable at the same instant.",
  methods: ["example"],
  derivedFrom: ["docs/architecture/workspace/execution.md"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const OWNER = "@test";
const TOKEN = "e2e-test-token";
const registryEnv = (): Record<string, string> => ({ AXM_TOKEN: TOKEN });
const publishSkill = (location: string, name: string) =>
  publishExtension({ registryLocation: location, owner: OWNER, plural: "skills", name });

const initWorkspace = (workspace: string, location: string) =>
  initRegistryWorkspace({ path: workspace, location, owner: OWNER, minimumReleaseAge: "0s" });

describe("Remote content precedes workspace transition", () => {
  it("acquires an installed archive before holding the workspace transition", async () => {
    const consumer = createTempDir();
    const lockPresentAtArchive: Array<boolean> = [];
    const registry = await startHttpRegistry({
      onArchiveRequest: () =>
        lockPresentAtArchive.push(
          fs.existsSync(path.join(consumer.path, ".axm", "tmp", "workspace-transition.lock")),
        ),
    });
    try {
      await publishSkill(registry.url, "archive-before-lock");
      await initWorkspace(consumer.path, registry.url);
      const result = await runCli(["install", `${OWNER}/skills/archive-before-lock`], {
        cwd: consumer.path,
        env: registryEnv(),
      });
      expect(result.exitCode, result.stderr).toBe(0);
      expect(lockPresentAtArchive).toEqual([false]);
    } finally {
      await registry.close();
      consumer.cleanup();
    }
  });

  it("acquires configured sync archives before holding the workspace transition", async () => {
    const consumer = createTempDir();
    const lockPresentAtArchive: Array<boolean> = [];
    const registry = await startHttpRegistry({
      onArchiveRequest: () =>
        lockPresentAtArchive.push(
          fs.existsSync(path.join(consumer.path, ".axm", "tmp", "workspace-transition.lock")),
        ),
    });
    const names = ["first-sync-source", "second-sync-source", "third-sync-source"];
    try {
      for (const name of names) await publishSkill(registry.url, name);
      const { settingsPath, settings } = await initWorkspace(consumer.path, registry.url);
      settings["skills"] = Object.fromEntries(
        names.map((name) => [name, `${OWNER}/skills/${name}`]),
      );
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

      const result = await runCli(["sync"], { cwd: consumer.path, env: registryEnv() });
      expect(result.exitCode, result.stderr).toBe(0);
      expect(lockPresentAtArchive).toEqual([false, false, false]);
    } finally {
      await registry.close();
      consumer.cleanup();
    }
  });

  it("acquires Git content before holding the workspace transition", async () => {
    const consumer = createTempDir();
    const lockPresentAtFetch: Array<boolean> = [];
    try {
      await withGitFixture(
        OWNER,
        () =>
          lockPresentAtFetch.push(
            fs.existsSync(path.join(consumer.path, ".axm", "tmp", "workspace-transition.lock")),
          ),
        async (url) => {
          const setup = await runCli(
            ["setup", "--yes", "--scope", "project", "--agent", "claude-code"],
            { cwd: consumer.path },
          );
          expect(setup.exitCode, setup.stderr).toBe(0);
          const result = await runCli(["install", url, "--skill", "git-before-lock"], {
            cwd: consumer.path,
          });
          expect(result.exitCode, result.stderr).toBe(0);
          expect(lockPresentAtFetch.length).toBeGreaterThan(0);
          expect(lockPresentAtFetch).toEqual(Array(lockPresentAtFetch.length).fill(false));
        },
      );
    } finally {
      consumer.cleanup();
    }
  });
});
