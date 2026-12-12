import * as Effect from "effect/Effect";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as FileSystem from "effect/FileSystem";
import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "@effect/vitest";
import { startMixedWorkspaceFixture } from "../benchmarks/mixed-workspace-fixture.js";
import {
  requireCleanProjections,
  verifyOutcome,
  workspaceState,
  type Scenario,
} from "../benchmarks/mixed-workspace-scenarios.js";

it.live("rejects an omitted shared Skill, a false settled report and an echoed Show request", () =>
  Effect.gen(function* () {
    const root = yield* (yield* FileSystem.FileSystem).makeTempDirectoryScoped({
      prefix: "axm-benchmark-outcome-",
    });
    const full = yield* startMixedWorkspaceFixture(root, 25, 0);
    const fqn = full.actionTarget.skills;
    const name = path.basename(fqn);
    const fixture = { ...full, direct: [fqn], manifest: { ...full.manifest, installed: [fqn] } };
    const workspace = path.join(root, "sample");
    const id = "test/" + fqn;
    const source = path.join(workspace, "agent_extensions", id);
    fs.mkdirSync(workspace);
    fs.writeFileSync(path.join(workspace, "axm.json"), JSON.stringify({ skills: { [name]: fqn } }));
    fs.writeFileSync(
      path.join(workspace, "axm.lock"),
      [
        "[[package]]",
        'id = "' + id + '"',
        'version = "1.0.0"',
        'archive = "fixture"',
        'tree = "fixture"',
      ].join("\n"),
    );
    const empty = workspaceState(fixture, workspace);
    fs.mkdirSync(path.join(source, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(source, "skill.json"),
      JSON.stringify({ owner: "@acme", name, version: "1.0.0" }),
    );
    fs.writeFileSync(path.join(source, "src", "SKILL.md"), "Fixture " + fqn + " release 1.0.0.");
    const targets = [".claude/skills", ".agents/skills"].map((dir) =>
      path.join(workspace, dir, name),
    );
    for (const target of targets) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.symlinkSync(path.join(source, "src"), target, "dir");
    }
    const settled = workspaceState(fixture, workspace, "outcome");
    const reply = (outcome: string, result: Record<string, unknown>) =>
      JSON.stringify({ ok: true, outcome, result });
    const noop = reply("no-op", { counts: { planned: 0, committed: 0 } });
    const apply = reply("applied", { counts: { planned: 0, committed: 1 } });
    const restore: Scenario = { id: "sync/restore-warm", args: ["sync"], start: "warm-restore" };
    expect(verifyOutcome(fixture, restore, empty, settled, apply).restored).toBe(1);
    for (const id of ["sync/preview", "sync/settled"]) {
      const scenario = { id, args: ["sync"] };
      expect(verifyOutcome(fixture, scenario, settled, settled, noop).outcome).toBe("no-op");
      expect(() => verifyOutcome(fixture, scenario, settled, settled, apply)).toThrow(
        "expected a settled no-op",
      );
      expect(() =>
        verifyOutcome(
          fixture,
          scenario,
          settled,
          settled,
          reply("no-op", { counts: { planned: 1, committed: 0 } }),
        ),
      ).toThrow("expected a settled no-op");
    }
    const request = { input: fqn, resolution: "resolved", subjectRefs: ["item"] };
    const show = { id: "show/skills", args: ["show", fqn], subject: fqn };
    expect(
      verifyOutcome(
        fixture,
        show,
        settled,
        settled,
        reply("completed", { requests: [request], items: [{ id: "item", identity: { fqn } }] }),
      ).outcome,
    ).toBe("completed");
    expect(() =>
      verifyOutcome(
        fixture,
        show,
        settled,
        settled,
        reply("completed", { requests: [request], items: [] }),
      ),
    ).toThrow("did not return the requested item");

    fs.unlinkSync(path.join(workspace, ".agents/skills", name));
    const missing = workspaceState(fixture, workspace, "outcome");
    expect(() => verifyOutcome(fixture, restore, empty, missing, apply)).toThrow(
      "incomplete or stale native projections",
    );
    fs.rmSync(path.join(source, "src"), { recursive: true });
    expect(() =>
      requireCleanProjections(workspaceState(fixture, workspace, "outcome").danglingSkillLinks),
    ).toThrow("Dangling projections");
    expect(workspaceState(fixture, workspace, "outcome").danglingSkillLinks).toEqual([
      path.join(".claude/skills", name),
    ]);
  }).pipe(Effect.scoped, Effect.provide(NodeFileSystem.layer)),
);
