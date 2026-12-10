import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { snapshotTree } from "@agentxm/test-support";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import { writeWorkspaceState } from "./test-support/protected-state.js";

export const executionBinding = defineExecutionBinding({
  requirements: ["cli/show/bounds-path-ownership", "cli/check/selection-is-explicit"],
  boundary: "process",
  rationale:
    "Typed inspection subprocesses resolve the actual authored manifest and an absent sibling in the selected workspace; ordinary check output records the selected assessment, strict policy, and path evidence.",
});

for (const [group, type] of [
  ["skills", "skill"],
  ["subagents", "subagent"],
  ["rules", "rule"],
  ["knowledge", "knowledge"],
  ["packs", "pack"],
] as const) {
  it(`${group} show and check resolve the selected manifest and refuse the missing path`, async () => {
    const f = makeDirectoryFixture();
    try {
      writeWorkspaceState(f.selected, { owner: "@acme", agents: ["claude-code"] });
      const run = (...args: string[]) =>
        f.run(["-C", f.selected, group, ...args, "--json", "--non-interactive"]);
      const name = "selected";
      const created = await run("new", name, "--description", "Path selection fixture");
      expect(created.exitCode, created.stdout + created.stderr).toBe(0);
      const manifest = path.join(group, name, type + ".json");
      const selected = fs.realpathSync(path.join(f.selected, manifest));
      const missing = path.join(group, "absent", type + ".json");
      expect(fs.existsSync(path.join(f.selected, missing))).toBe(false);
      const before = snapshotTree(f.selected);
      const request = {
        kind: "path",
        resolution: "resolved",
        code: 0,
        path: { entry: selected, referent: selected },
      };
      const item = { identity: { name, type }, observed: { state: "present" } };
      const show = await run("show", "--path", manifest);
      expect(show.exitCode, show.stdout + show.stderr).toBe(0);
      expect(JSON.parse(show.stdout)).toMatchObject({
        result: { requests: [request], items: [item] },
      });
      const check = await run("check", "--path", manifest, "--checks", "ownership", "--strict");
      expect([0, 1]).toContain(check.exitCode);
      expect(JSON.parse(check.stdout)).toMatchObject({
        result: {
          checks: ["ownership"],
          strict: true,
          selection: { requests: [request] },
          inspection: { items: [item] },
          assessments: [
            { kind: "compatibility", coverage: { state: "not-requested" } },
            { kind: "ownership", coverage: { state: "complete" } },
            { kind: "lint", coverage: { state: "not-requested" } },
            { kind: "convergence", coverage: { state: "not-requested" } },
          ],
        },
      });
      const absent = { kind: "path", resolution: "not-found", code: 3 };
      const noShow = await run("show", "--path", missing);
      expect(noShow.exitCode, noShow.stdout).toBe(3);
      expect(JSON.parse(noShow.stdout)).toMatchObject({
        result: { requests: [absent], items: [] },
      });
      const noCheck = await run("check", "--path", missing, "--checks", "lint");
      expect(noCheck.exitCode, noCheck.stdout).toBe(1);
      expect(JSON.parse(noCheck.stdout)).toMatchObject({
        result: {
          checks: ["lint"],
          strict: false,
          selection: { requests: [absent] },
          verdict: { ok: false },
        },
      });
      expect(snapshotTree(f.selected)).toEqual(before);
    } finally {
      f.cleanup();
    }
  });
}

it("root check resolves the selected rule path and reapplies an explicit type filter to the same native file", async () => {
  const fixture = makeDirectoryFixture();
  try {
    writeWorkspaceState(fixture.selected, { owner: "@acme", agents: [] });
    const run = (...args: string[]) =>
      fixture.run(["-C", fixture.selected, ...args, "--json", "--non-interactive"]);
    const created = await run(
      "rules",
      "new",
      "selected",
      "--description",
      "Path selection fixture",
    );
    expect(created.exitCode, created.stdout + created.stderr).toBe(0);
    const relative = path.join("rules", "selected", "rule.json");
    const manifest = fs.realpathSync(path.join(fixture.selected, relative));
    const rootCheck = (type: string, input = relative) =>
      run("check", "--path", input, "--type", type, "--checks", "ownership", "--strict");
    const before = snapshotTree(fixture.selected);
    const rule = await rootCheck("rule");
    expect([0, 1]).toContain(rule.exitCode);
    const selected = {
      kind: "path",
      resolution: "resolved",
      path: { entry: manifest, referent: manifest },
    };
    expect(JSON.parse(rule.stdout)).toMatchObject({
      result: {
        strict: true,
        selection: { requests: [selected] },
        inspection: {
          items: [{ identity: { type: "rule", name: "selected" }, observed: { state: "present" } }],
        },
      },
    });
    const other = await rootCheck("skill");
    expect([0, 1]).toContain(other.exitCode);
    expect(JSON.parse(other.stdout)).toMatchObject({
      result: {
        selection: { requests: [{ ...selected, reason: "No established AXM owner." }] },
        inspection: {
          items: [{ identity: { name: "rule.json", source: { authority: "unmanaged" } } }],
        },
      },
    });
    const absent = path.join("rules", "absent", "rule.json");
    expect(fs.existsSync(path.join(fixture.selected, absent))).toBe(false);
    const missing = await rootCheck("rule", absent);
    expect(missing.exitCode).toBe(1);
    expect(JSON.parse(missing.stdout)).toMatchObject({
      result: {
        selection: { requests: [{ kind: "path", resolution: "not-found" }] },
        verdict: { ok: false },
      },
    });
    expect(snapshotTree(fixture.selected)).toEqual(before);
  } finally {
    fixture.cleanup();
  }
});
