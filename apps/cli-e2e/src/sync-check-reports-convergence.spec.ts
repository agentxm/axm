import * as fs from "node:fs";
import * as path from "node:path";

import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { makeDirectoryFixture, unattendedProjectSetup } from "./test-support/directory-harness.js";
import { snapshotProtectedState } from "@agentxm/test-support";
import { selectAuthoredMcpRemote } from "./test-support/protected-state.js";

export const specification = defineSpecification({
  requirement: "cli/sync/check-reports-convergence",
  title: "A sync check reports whether managed output needs updating",
  statement:
    "When sync --preview --fail-on-change can assess workspace, type or target reconciliation, AXM shall return exit status 0 with a no-op result when no reconciliation is needed and exit status 1 with divergence and the complete preview plan when changes are needed.",
  class: "functional",
  role: "interface",
  goals: ["workspace-intent-fidelity", "machine-automation"],
  boundary: "process",
  boundaryRationale:
    "Separate invocations of the built CLI expose the exit status and machine result consumed by automation, including the distinction between an ordinary preview and a convergence check against the same persisted workspace.",
  methods: ["example"],
  derivedFrom: [
    "cli/sync/preview-is-pure",
    "apps/cli/src/root/sync/handler.test.ts",
    "apps/cli/help/topics/workspace-state.md",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

/**
 * The published plan-result fields a convergence check is read for. Only what
 * these examples consume is declared, so the decode stays independent of the
 * producer's own schema.
 */
const SyncPlanDocument = Schema.Struct({
  outcome: Schema.String,
  mode: Schema.String,
  result: Schema.Struct({
    contract: Schema.String,
    divergence: Schema.optional(Schema.Boolean),
    counts: Schema.Struct({ committed: Schema.Number }),
    // Units stay unknown so the comparison between two invocations is over
    // the whole unit, not a narrowed projection of it.
    units: Schema.Array(Schema.Unknown),
  }),
});

const decodePlan = Schema.decodeUnknownSync(SyncPlanDocument);
const readPlan = (stdout: string) => {
  const document: unknown = JSON.parse(stdout);
  return decodePlan(document);
};

describe("Sync convergence check", () => {
  it("counts a shared MCP withdrawal once and treats retained entries as converged", async () => {
    const fixture = makeDirectoryFixture();
    try {
      const root = fixture.selected;
      const run = (...args: string[]) =>
        fixture.run(["-C", root, ...args, "--non-interactive", "--json"]);
      const check = (...selection: string[]) =>
        run("sync", ...selection, "--preview", "--fail-on-change");
      const named = "@acme/mcps/design";
      const typed = ["--type", "mcp-server"];
      const settings = path.join(root, "axm.json");
      const shared = path.join(root, ".mcp.json");
      const codex = path.join(root, ".codex", "config.toml");
      const agents = ["claude-code", "github-copilot-cli", "codex"];
      fs.writeFileSync(settings, JSON.stringify({ owner: "@acme", agents }));
      const created = await run("mcps", "new", "design");
      expect(created.exitCode, created.stdout + created.stderr).toBe(0);
      expect(fs.existsSync(shared)).toBe(false);
      expect(fs.existsSync(codex)).toBe(false);
      const url = selectAuthoredMcpRemote(root, "design");
      const enabled = await run("mcps", "enable", "design", "--accept-execution-changes");
      expect(enabled.exitCode, enabled.stdout + enabled.stderr).toBe(0);
      const original = fs.readFileSync(codex, "utf8");
      const converged = async (...selection: string[]) => {
        const before = snapshotProtectedState(root);
        const result = await check(...selection);
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        expect(readPlan(result.stdout)).toMatchObject({ outcome: "no-op", result: { units: [] } });
        expect(snapshotProtectedState(root)).toEqual(before);
      };
      await converged(named);
      const disabled = await run("mcps", "disable", "design");
      expect(disabled.exitCode, disabled.stdout + disabled.stderr).toBe(0);
      expect(fs.readFileSync(codex, "utf8")).toBe(
        original.replace("enabled = true", "enabled = false"),
      );
      await converged(...typed);

      const keep = { command: "keep" };
      fs.writeFileSync(
        shared,
        JSON.stringify({ mcpServers: { design: { type: "http", url }, other: keep } }),
      );
      fs.writeFileSync(codex, original);
      const drifted = snapshotProtectedState(root);
      const preview = await check(named);
      expect(preview.exitCode, preview.stdout + preview.stderr).toBe(1);
      expect(readPlan(preview.stdout).result.units).toEqual([
        expect.objectContaining({ id: "mcp-server:disable:design" }),
      ]);
      expect(snapshotProtectedState(root)).toEqual(drifted);
      const applied = await run("sync", named);
      expect(applied.exitCode, applied.stdout + applied.stderr).toBe(0);
      expect(readPlan(applied.stdout).result.counts.committed).toBe(1);
      expect(JSON.parse(fs.readFileSync(shared, "utf8"))).toEqual({ mcpServers: { other: keep } });
      expect(fs.readFileSync(codex, "utf8")).toBe(
        original.replace("enabled = true", "enabled = false"),
      );
      await converged(named);
      const again = await run("mcps", "enable", "design", "--accept-execution-changes");
      expect(again.exitCode, again.stdout + again.stderr).toBe(0);
      expect(fs.readFileSync(codex, "utf8")).toBe(original);
      await converged(...typed);
    } finally {
      fixture.cleanup();
    }
  }, 90_000);

  it("distinguishes a current workspace from a divergent preview through the process exit status", async () => {
    const fixture = makeDirectoryFixture();
    try {
      const run = (args: ReadonlyArray<string>) =>
        fixture.run(["-C", fixture.selected, ...args, "--non-interactive", "--json"]);
      const setup = await fixture.run(["-C", fixture.selected, ...unattendedProjectSetup]);
      expect(setup.exitCode, setup.stdout + setup.stderr).toBe(0);
      const synchronized = await run(["sync"]);
      expect(synchronized.exitCode, synchronized.stdout + synchronized.stderr).toBe(0);
      const currentBefore = snapshotProtectedState(fixture.selected);

      const current = await run(["sync", "--preview", "--fail-on-change"]);

      expect(current.exitCode, current.stdout + current.stderr).toBe(0);
      const currentPlan = readPlan(current.stdout);
      expect(currentPlan).toMatchObject({
        outcome: "no-op",
        mode: "preview",
        result: { contract: "plan-result-v4", counts: { committed: 0 }, units: [] },
      });
      expect(currentPlan.result.divergence).toBeUndefined();
      expect(snapshotProtectedState(fixture.selected)).toEqual(currentBefore);

      const nativePath = path.join(fixture.selected, ".mcp.json");
      fs.writeFileSync(
        nativePath,
        JSON.stringify(
          {
            mcpServers: {
              obsolete: {
                "x-axm": {
                  v: 1,
                  managed: true,
                  ext: "@workspace/mcps/obsolete",
                  source: "inline",
                },
                command: "node",
                args: ["obsolete-server.js"],
              },
              unrelated: { command: "node", args: ["keep-server.js"] },
            },
          },
          null,
          2,
        ),
      );
      const unownedBefore = snapshotProtectedState(fixture.selected);
      const unowned = await run(["sync", "--preview", "--fail-on-change"]);
      expect(unowned.exitCode, unowned.stdout + unowned.stderr).toBe(0);
      expect(readPlan(unowned.stdout)).toMatchObject({ outcome: "no-op", result: { units: [] } });
      expect(snapshotProtectedState(fixture.selected)).toEqual(unownedBefore);

      // A marker without accepted source authority cannot create a cleanup
      // obligation. Remove an actual configured projection to introduce drift.
      fs.unlinkSync(path.join(fixture.selected, ".claude", "skills", "axm"));
      const divergentBefore = snapshotProtectedState(fixture.selected);
      const ordinary = await run(["sync", "--preview"]);
      expect(ordinary.exitCode, ordinary.stdout + ordinary.stderr).toBe(0);
      const ordinaryPlan = readPlan(ordinary.stdout);
      expect(ordinaryPlan.outcome).toBe("previewed");
      expect(ordinaryPlan.result.units.length).toBeGreaterThan(0);
      expect(snapshotProtectedState(fixture.selected)).toEqual(divergentBefore);

      const divergent = await run(["sync", "--preview", "--fail-on-change"]);

      expect(divergent.exitCode, divergent.stdout + divergent.stderr).toBe(1);
      const divergentPlan = readPlan(divergent.stdout);
      expect(divergentPlan).toMatchObject({
        outcome: "previewed",
        mode: "preview",
        result: { contract: "plan-result-v4", divergence: true, counts: { committed: 0 } },
      });
      expect(divergentPlan.result.units).toEqual(ordinaryPlan.result.units);
      expect(divergentPlan.result.units).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: "skill:axm", state: "ready" })]),
      );
      expect(snapshotProtectedState(fixture.selected)).toEqual(divergentBefore);
    } finally {
      fixture.cleanup();
    }
  }, 90_000);
});
