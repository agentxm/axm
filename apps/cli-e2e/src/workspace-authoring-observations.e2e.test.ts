import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import { expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { snapshotTree } from "@agentxm/test-support";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import {
  writeWorkspaceState,
  writeAuthoredSkill,
  selectAuthoredMcpRemote,
} from "./test-support/protected-state.js";
import { writeLocalSkillPackage } from "./test-support/spec-file-store.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/creation-uses-configured-workspace-ownership",
    "cli/rules/new/creates-enabled-workspace-content",
    "cli/install/selects-requested-source-extensions",
    "cli/install-forms-express-same-intent",
    "cli/fork/creates-distinct-workspace-extension",
    "cli/fork/refuses-ambiguous-or-conflicting-extensions",
    "cli/native-imports-preserve-content-and-source",
    "cli/skills/install/preserves-authored-official-skill",
  ],
  boundary: "process",
  rationale:
    "The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.",
});

const variants = [
  { route: "skills", type: "skill", file: "skill.json" },
  { route: "subagents", type: "subagent", file: "subagent.json" },
  { route: "hooks", type: "hook", file: "hook.json" },
  { route: "mcps", type: "mcp-server", file: "mcp.json" },
  { route: "knowledge", type: "knowledge", file: "knowledge.json" },
  { route: "packs", type: "pack", file: "pack.json" },
  { route: "rules", type: "rule", file: "rule.json" },
] as const;

const previewUnits = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      ok: Schema.Literal(true),
      mode: Schema.Literal("preview"),
      result: Schema.Struct({
        units: Schema.Array(Schema.Struct({ id: Schema.String })),
      }),
    }),
  ),
);

it.each(variants)(
  "establishes the author and selects exact or all $route packages through root and typed commands",
  async ({ route, type, file }) => {
    const fixture = makeDirectoryFixture();
    try {
      writeWorkspaceState(fixture.invoking, { agents: ["claude-code"] });
      writeWorkspaceState(fixture.selected, { owner: "@consumer", agents: ["claude-code"] });
      const run = (cwd: string, ...args: string[]) =>
        fixture.run(["-C", cwd, ...args, "--json", "--non-interactive", "--quiet"]);
      const collection = path.join(fixture.root, "collection");
      fs.mkdirSync(collection);
      for (const name of ["selected", "sibling"]) {
        const description = "Authored " + type + " " + name + ".";
        const args = [
          route,
          "new",
          name,
          "--owner",
          "@acme",
          "--description",
          description,
          ...(route === "rules" ? ["--title", "Selected rule " + name] : []),
        ];
        const result = await run(fixture.invoking, ...args);
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        const settings = JSON.parse(
          fs.readFileSync(path.join(fixture.invoking, "axm.json"), "utf8"),
        );
        expect(settings.owner).toBe("@acme");
        const packageRoot = path.join(fixture.invoking, route, name);
        expect(JSON.parse(fs.readFileSync(path.join(packageRoot, file), "utf8"))).toMatchObject({
          owner: "@acme",
          type,
          name,
          description,
          ...(route === "rules" ? { title: "Selected rule " + name } : {}),
        });
        if (route === "rules")
          expect(fs.readFileSync(path.join(packageRoot, "src", "RULE.md"), "utf8")).toContain(
            "# Selected rule " + name,
          );
        if (route === "mcps") selectAuthoredMcpRemote(fixture.invoking, name);
        fs.cpSync(packageRoot, path.join(collection, name), { recursive: true });
      }
      const authored = snapshotTree(fixture.invoking);
      const wrongOwner = await run(
        fixture.invoking,
        route,
        "new",
        "other",
        "--owner",
        "@other",
        "--preview",
      );
      expect(wrongOwner.exitCode).not.toBe(0);
      expect(wrongOwner.stdout).toContain("@acme");
      expect(wrongOwner.stdout).toContain("@other");
      expect(snapshotTree(fixture.invoking)).toEqual(authored);
      const before = snapshotTree(fixture.selected);
      for (const command of [["install"], [route, "install"]]) {
        for (const [names, selectors] of [
          [["selected"], ["--" + type, "selected"]],
          [["selected", "sibling"], ["--all"]],
        ] as const) {
          const preview = await run(
            fixture.selected,
            ...command,
            collection,
            ...selectors,
            "--preview",
          );
          expect(preview.exitCode, preview.stdout + preview.stderr).toBe(0);
          const expected = names.map((name) =>
            type === "pack" ? "@acme/packs/" + name : type + ":" + name,
          );
          if (names.length > 1) {
            if (type === "hook") expected.push("projection:hook:units");
            if (type === "knowledge") expected.push("projection:knowledge:discovery-region");
            if (type === "rule") expected.push("projection:rule:instructions-region");
          }
          expect(
            previewUnits(preview.stdout)
              .result.units.map((unit) => unit.id)
              .sort(),
          ).toEqual(expected.sort());
        }
        const none = await run(
          fixture.selected,
          ...command,
          collection,
          "--" + type,
          "absent",
          "--preview",
        );
        expect(none.exitCode, none.stdout).toBe(3);
        expect(JSON.parse(none.stdout)).toMatchObject({ ok: false, code: "not_found" });
      }
      expect(snapshotTree(fixture.selected)).toEqual(before);
    } finally {
      fixture.cleanup();
    }
  },
  120_000,
);

it("forks only the selected package from an ambiguous directory and enables its projection", async () => {
  const fixture = makeDirectoryFixture();
  try {
    writeWorkspaceState(fixture.invoking, { owner: "@acme", agents: ["claude-code"] });
    writeLocalSkillPackage(fixture.invoking, { name: "first", body: "First input, preserved." });
    writeLocalSkillPackage(fixture.invoking, { name: "second", body: "Second independent input." });
    const source = path.join(fixture.invoking, "vendor");
    const run = (...args: string[]) =>
      fixture.run([
        "fork",
        "./vendor",
        "@acme/skills/accepted",
        ...args,
        "--quiet",
        "--json",
        "--non-interactive",
      ]);
    const before = snapshotTree(fixture.invoking);
    const ambiguous = await run("--preview");
    expect(ambiguous.exitCode, ambiguous.stdout).toBe(9);
    expect(ambiguous.stdout).toContain("--source-extension");
    const missing = await run("--source-extension", "@acme/skills/absent", "--preview");
    expect(missing.exitCode, missing.stdout).toBe(3);
    const args = ["--source-extension", "@acme/skills/second", "--enable"];
    const preview = await run(...args, "--preview");
    expect(preview.exitCode, preview.stdout).toBe(0);
    expect(snapshotTree(fixture.invoking)).toEqual(before);
    const original = snapshotTree(source);
    const result = await run(...args);
    expect(result.exitCode, result.stdout + result.stderr).toBe(0);
    expect(snapshotTree(source)).toEqual(original);
    for (const relative of ["skills/accepted/src/SKILL.md", ".claude/skills/second/SKILL.md"])
      expect(fs.readFileSync(path.join(fixture.invoking, relative), "utf8")).toContain(
        "Second independent input.",
      );
    expect(
      JSON.parse(fs.readFileSync(path.join(fixture.invoking, "axm.json"), "utf8")),
    ).toMatchObject({ skills: { accepted: "workspace" } });
  } finally {
    fixture.cleanup();
  }
}, 120_000);

it("enables the imported native Skill while preserving its original bytes", async () => {
  const fixture = makeDirectoryFixture();
  try {
    writeWorkspaceState(fixture.invoking, { owner: "@acme", agents: ["claude-code"] });
    const native = path.join(fixture.invoking, "origin");
    fs.mkdirSync(native);
    const content =
      "---\nname: native-review\ndescription: Review changes\n---\n\nObserve the original bytes.\n";
    fs.writeFileSync(path.join(native, "SKILL.md"), content);
    const args = [
      "skills",
      "import",
      "./origin",
      "@acme/skills/native-review",
      "--enable",
      "--quiet",
      "--json",
      "--non-interactive",
    ];
    const preview = await fixture.run([...args, "--preview"]);
    expect(preview.exitCode, preview.stdout + preview.stderr).toBe(0);
    expect(fs.existsSync(path.join(fixture.invoking, "skills/native-review"))).toBe(false);
    const applied = await fixture.run(args);
    expect(applied.exitCode, applied.stdout + applied.stderr).toBe(0);
    for (const relative of [
      "origin/SKILL.md",
      "skills/native-review/src/SKILL.md",
      ".claude/skills/native-review/SKILL.md",
    ])
      expect(fs.readFileSync(path.join(fixture.invoking, relative), "utf8")).toBe(content);
  } finally {
    fixture.cleanup();
  }
}, 120_000);

it("refuses bundled recovery over an authored official Skill and preserves its bytes", async () => {
  const fixture = makeDirectoryFixture();
  try {
    writeWorkspaceState(fixture.invoking, { owner: "@agentxm", agents: ["claude-code"] });
    writeAuthoredSkill(fixture.invoking, {
      name: "axm",
      description: "Locally authored official guidance.",
    });
    const manifest = path.join(fixture.invoking, "skills", "axm", "skill.json");
    fs.writeFileSync(
      manifest,
      JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, "utf8")), owner: "@agentxm" }),
    );
    fs.writeFileSync(
      path.join(fixture.invoking, "axm.json"),
      JSON.stringify({ owner: "@agentxm", agents: ["claude-code"], skills: { axm: "workspace" } }),
    );
    const before = snapshotTree(fixture.invoking);
    const result = await fixture.run([
      "skills",
      "install",
      "@agentxm/skills/axm",
      "--bundled",
      "--json",
      "--non-interactive",
      "--offline",
    ]);
    expect(result.exitCode, result.stdout).not.toBe(0);
    expect(result.stdout).toContain("workspace");
    expect(snapshotTree(fixture.invoking)).toEqual(before);
  } finally {
    fixture.cleanup();
  }
}, 120_000);
