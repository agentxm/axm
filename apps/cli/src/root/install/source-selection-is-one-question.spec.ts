import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { afterEach, beforeEach } from "vitest";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { defineSpecification } from "@agentxm/specification-metadata";
import { ReleaseAgePosture } from "@agentxm/workspace-kernel/resolution";
import { layer as coreWorkspaceLayer } from "@agentxm/workspace-kernel/workspace-state/live";

import { makeTestScreen, rendered } from "../../test-support/test-screen.js";
import {
  cliTestBuiltInSources,
  makeWorkspaceLifecycleTestContext,
} from "../../test-support/test-helpers.js";
import { handleInstall } from "./handler.js";

export const specification = defineSpecification({
  requirement: "cli/install/source-selection-is-one-question",
  title: "Choosing what to install from a source is one question",
  statement:
    "Where a prompt can open and an install request leaves open what to take from a source, AXM shall identify the source when safe to display, state how many extensions of each type it offers and the category count for a single type spanning multiple categories, and ask one question listing all choices, Packs first. AXM shall distinguish types in a mixed list and same-name skills by source path, keep focused descriptions within the space left on the row, and show the extensions a picked Pack brings as included without counting them among those picked. AXM shall require at least one selection and leave workspace state unchanged on cancellation.",
  class: "human-factors",
  role: "experience",
  goals: ["extension-adoption", "workspace-intent-fidelity"],
  boundaryRationale:
    "The install handler discovers native source packages and observes unchanged workspace state after cancellation; scripted questions do not establish terminal-emulator rendering.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [
    "cli/install/selects-requested-source-extensions",
    "cli/interactions-retain-context-and-disposition",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [
    "How should the question show an extension the workspace already desires, directly or through a Pack?",
  ],
  limitations: [
    {
      limitation:
        "The scripted terminal replays keys through the production prompt. These examples do not establish behavior with a remote Git source.",
      retirementCondition: "Exercise source selection against a remote Git fixture.",
    },
  ],
});

const writeManifest = (directory: string, manifest: Readonly<Record<string, unknown>>): void => {
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(
    path.join(directory, `${String(manifest["type"])}.json`),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
};

const writeSkill = (directory: string, name: string, owner = "@acme"): void => {
  writeManifest(directory, {
    owner,
    type: "skill",
    name,
    version: "1.0.0",
    description: `The ${name} skill.`,
  });
  fs.mkdirSync(path.join(directory, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(directory, "src", "SKILL.md"),
    `---\nname: "${name}"\ndescription: "The ${name} skill."\n---\n\n# ${name}\n`,
  );
};

/**
 * A source that authors a Pack, the skill it brings, a skill and a rule of
 * their own, and keeps one skill it installed from another publisher.
 */
const writeSource = (root: string): string => {
  const source = path.join(root, "upstream");
  writeSkill(path.join(source, "skills", "review"), "review");
  writeSkill(path.join(source, "skills", "lint"), "lint");
  writeManifest(path.join(source, "rules", "style"), {
    owner: "@acme",
    type: "rule",
    name: "style",
    version: "1.0.0",
    description: "Guidance for style.",
  });
  fs.mkdirSync(path.join(source, "rules", "style", "src"), { recursive: true });
  fs.writeFileSync(path.join(source, "rules", "style", "src", "RULE.md"), "# style\n");
  writeManifest(path.join(source, "packs", "kit"), {
    owner: "@acme",
    type: "pack",
    name: "kit",
    version: "1.0.0",
    description: "Everything for review.",
    dependencies: { "@acme/skills/review": "^1.0.0" },
  });
  writeSkill(
    path.join(source, "agent_extensions", "registry.example", "@other", "skills", "audit"),
    "audit",
    "@other",
  );
  return source;
};

describe("Choosing what to install from a source", () => {
  let tempDir: string;
  let projectDir: string;
  let originalCwd: string;
  let originalHome: string | undefined;

  beforeEach(() => {
    originalCwd = process.cwd();
    originalHome = process.env["HOME"];
    tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "source-selection-")));
    projectDir = path.join(tempDir, "project");
    const userHome = path.join(tempDir, "home");
    fs.mkdirSync(projectDir);
    fs.mkdirSync(userHome);
    fs.writeFileSync(
      path.join(projectDir, "axm.json"),
      `${JSON.stringify({ owner: "@acme", agents: ["claude-code"], instructionFiles: false }, null, 2)}\n`,
    );
    process.chdir(projectDir);
    process.env["HOME"] = userHome;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (originalHome === undefined) delete process.env["HOME"];
    else process.env["HOME"] = originalHome;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  /** The root install as its command runs it, naming a source and nothing else. */
  const install = (source: string, screen: ReturnType<typeof makeTestScreen>) => {
    const context = makeWorkspaceLifecycleTestContext({
      flags: { nonInteractive: false },
      screenLayer: screen.layer,
      workspaceLayer: coreWorkspaceLayer({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(projectDir),
        builtInSources: cliTestBuiltInSources(),
      }),
      wsOptions: { projectRoot: projectDir },
    });
    return handleInstall({
      type: Option.none(),
      source: Option.some(source),
      selectors: {},
      all: false,
      preview: false,
      bind: [],
      bindEnv: [],
      localName: Option.none(),
      bundled: false,
    }).pipe(Effect.provideService(ReleaseAgePosture, "enforce"), Effect.provide(context.fullLayer));
  };

  const settings = (): Readonly<Record<string, unknown>> => {
    const parsed: unknown = JSON.parse(fs.readFileSync("axm.json", "utf8"));
    if (typeof parsed !== "object" || parsed === null) throw new Error("Expected settings");
    return { ...parsed };
  };

  it.effect("states what the source offers, then asks once across every type", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["down", "down", "space", "enter"]);

      const source = writeSource(tempDir);
      yield* install(source, screen);

      const output = rendered(screen.state);
      expect(output).toContain(`Resolved ${source}`);
      expect(output).toContain("Found 1 pack, 2 skills, 1 rule");
      expect(output.indexOf("Found 1 pack")).toBeLessThan(output.indexOf("Select extensions"));
      expect(screen.state.script.views).toHaveLength(1);
      const view = screen.state.script.views[0];
      for (const fact of [
        "Select all 4 extensions",
        "Select extensions",
        "Packs/kit",
        "includes skill review",
        "Skills/lint",
        "Skills/review",
        "Rules/style",
      ]) {
        expect(view).toContain(fact);
      }

      expect(settings()["packs"]).toMatchObject({ kit: expect.anything() });
      // The Pack brought its member; nobody picked it in its own right.
      expect(
        settings()["skills"],
        "the included member is not desired in its own right",
      ).toBeUndefined();
      expect(fs.readFileSync("axm.lock", "utf8")).toContain("review");
    }),
  );

  it.effect("shows all choices that fit on the first page and describes the focused skill", () =>
    Effect.gen(function* () {
      const source = path.join(tempDir, "upstream");
      const names = Array.from({ length: 12 }, (_, i) => `review-${String(i + 1)}`);
      for (const name of names) writeSkill(path.join(source, "skills", name), name);
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["down", "down", "escape"]);

      yield* install(source, screen).pipe(Effect.flip);

      const opening = screen.state.docs.find(({ doc }) => doc.includes("Select skills"));
      for (const name of names) expect(opening?.doc).toContain(name);
      expect(screen.state.script.views[0]).toContain("The review-1 skill.");
    }),
  );

  it.effect("qualifies only duplicate skills and installs just the chosen source path", () =>
    Effect.gen(function* () {
      const source = path.join(tempDir, "upstream");
      for (const [folder, name] of [
        ["one", "draft"],
        ["one", "review"],
        ["two", "review"],
      ] as const) {
        const directory = path.join(source, folder, name);
        fs.mkdirSync(directory, { recursive: true });
        fs.writeFileSync(
          path.join(directory, "SKILL.md"),
          `---\nname: ${name}\ndescription: Review from ${folder}. More detail.\n---\n# ${folder}\n`,
        );
      }
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["down", "down", "down", "down", "space", "enter"]);
      yield* install(source, screen);
      const view = screen.state.script.views[0];
      expect(rendered(screen.state)).toContain("Found 3 skills across 2 categories");
      expect(view).toContain("one/review");
      expect(view).toContain("two/review");
      expect(view).toContain("draft");
      expect(view).not.toContain("one/draft");
      expect(view).toContain("[one] Review from one.");
      expect(view).not.toContain("More detail.");
      const installed = fs.readdirSync(".claude/skills");
      expect(installed).toHaveLength(1);
      for (const name of installed) {
        expect(fs.readFileSync(path.join(".claude/skills", name, "SKILL.md"), "utf8")).toContain(
          "# two",
        );
      }
    }),
  );

  it.effect("changes nothing when the question is cancelled", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["escape"]);
      const before = fs.readFileSync("axm.json", "utf8");

      const failure = yield* install(writeSource(tempDir), screen).pipe(Effect.flip);

      expect(failure).toMatchObject({ _tag: "InstallSelectionCancelled" });
      expect(fs.readFileSync("axm.json", "utf8")).toBe(before);
      expect(fs.existsSync("axm.lock")).toBe(false);
      expect(fs.existsSync("agent_extensions")).toBe(false);
    }),
  );
});
