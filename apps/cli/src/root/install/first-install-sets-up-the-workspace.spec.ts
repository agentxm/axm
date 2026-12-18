import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { defineSpecification } from "@agentxm/specification-metadata";

import { useFirstInstallProject } from "../../test-support/first-install-harness.js";
import { agentKeys } from "../../test-support/scripted-ask.js";
import { makeTestScreen, rendered } from "../../test-support/test-screen.js";
import { setUpFirstUse } from "../shared/first-use.js";

export const specification = defineSpecification({
  requirement: "cli/install/first-install-sets-up-the-workspace",
  title: "A first install a person can answer sets the workspace up",
  statement:
    "Where a prompt can open, an install applied into an uninitialized scope shall, after the person has selected what to install, offer compatible agents for a skill install when none were named, ask in one project instruction choice whether and from which file to manage instructions, summarize the selected extensions, source, configured agents and planned destinations separately from the workspace changes, and show the bundled AXM skill in the setup plan. Before approval AXM shall group the unsupported agent outputs identified by the plan for each extension type, naming the affected agents and, when only some extensions of a type are unsupported, the affected extensions. On approval AXM shall install the bundled skill within the setup transaction before installing the selected extensions. A cancelled or empty selection shall ask nothing further, and a cancelled question or declined plan shall write no state. For new skills AXM shall report the resulting delivery and a relevant inspection command.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption", "workspace-intent-fidelity"],
  boundaryRationale:
    "The production first-use and install handlers run over native temporary directories; settings, instruction links and installed content establish the accepted setup outcome. Scripted questions do not establish terminal-emulator rendering.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [
    "cli/install/first-install-establishes-minimal-state",
    "cli/setup/first-use-plan-and-migration",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [
    "A Skills-manager handoff into an uninitialized scope sets the workspace up the same way, but no example here exercises that route.",
  ],
});

describe("First install where a person can answer", () => {
  const { writeSource, install } = useFirstInstallProject();

  /** The install as its command runs it where a person can answer setup's questions. */
  const setUpInstall = (source: string, screen: ReturnType<typeof makeTestScreen>) =>
    install(source, screen, setUpFirstUse({ scope: "project", agents: [] }));

  it.effect("runs setup after the selection and installs into the workspace it creates", () =>
    Effect.gen(function* () {
      fs.writeFileSync("CLAUDE.md", "# Team\n");
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(
        ["down", "down", "space", "enter"],
        agentKeys("claude-code", "project"),
        ["enter"],
        ["y"],
      );

      yield* setUpInstall(writeSource(["review", "triage"]), screen);

      expect(screen.state.script.views).toEqual([
        expect.stringContaining("Select skills"),
        expect.stringContaining("Select agents"),
        expect.stringContaining("Project instructions"),
        expect.stringContaining("Set up project and install review?"),
      ]);
      const output = rendered(screen.state);
      const review = output.split("Set up project and install review?")[0];
      expect(review).toMatch(
        /Installation summary\s+Skill\s+review\s+Source\s+.+\s+Agent\s+Claude Code\s+Destinations?/u,
      );
      expect(review).toContain("Workspace changes");
      expect(review).toContain(".claude/skills/review");
      expect(review).toContain("Workspace setup will remain if installation fails.");
      expect(screen.state.script.views[1]).not.toContain("Codemaker");
      expect(review).toContain("bundled AXM skill");
      expect(fs.existsSync(".claude/skills/axm/SKILL.md")).toBe(true);
      expect(output).toContain("Selected Claude Code");
      expect(output).toContain("Installed 1 skill for Claude Code");
      expect(output).toMatch(/\+\s+skills\/review\s+installed/u);
      expect(output).not.toContain("axm skills show review");
      const settings: unknown = JSON.parse(fs.readFileSync("axm.json", "utf8"));
      expect(settings).toMatchObject({
        agents: ["claude-code"],
        instructionFiles: { fileName: "AGENTS.md" },
      });
      expect(settings).toHaveProperty("skills.review");
      expect(settings).not.toHaveProperty("skills.triage");
      expect(fs.readFileSync("AGENTS.md", "utf8")).toBe("# Team\n");
      expect(fs.lstatSync("CLAUDE.md").isSymbolicLink()).toBe(true);
      expect(fs.existsSync(".claude/skills/review/SKILL.md")).toBe(true);
    }),
  );

  it.effect("skips agents the request named and records a declined instruction choice", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["down", "down", "space", "enter"], ["up", "enter"], ["y"]);

      yield* install(
        writeSource(["review"]),
        screen,
        setUpFirstUse({ scope: "project", agents: ["codex"] }),
      );

      expect(screen.state.script.views).toEqual([
        expect.stringContaining("Select skills"),
        expect.stringContaining("Project instructions"),
        expect.stringContaining("Set up project and install review?"),
      ]);
      expect(JSON.parse(fs.readFileSync("axm.json", "utf8"))).toMatchObject({
        agents: ["codex"],
        instructionFiles: false,
      });
      expect(fs.existsSync("AGENTS.md")).toBe(false);
    }),
  );

  it.effect(
    "warns about a named incompatible agent before approval and reports partial delivery",
    () =>
      Effect.gen(function* () {
        const screen = makeTestScreen({ interactive: true });
        screen.state.script.keys.push(["down", "down", "space", "enter"], ["up", "enter"], ["y"]);
        yield* install(
          writeSource(["review"]),
          screen,
          setUpFirstUse({ scope: "project", agents: ["augment", "codemaker"] }),
        );
        const output = rendered(screen.state);
        expect(output.split("Set up project and install review?")[0]).toContain(
          "Skills unavailable for Codemaker",
        );
        expect(output).toContain("Installed 1 skill for 1 of 2 configured agents");
        expect(output).toContain("axm agents list");
        expect(fs.existsSync(".augment/skills/review/SKILL.md")).toBe(true);
        expect(fs.existsSync(".codemaker/skills/review")).toBe(false);
      }),
  );

  it.effect("distinguishes partial subagent support in a mixed install before approval", () =>
    Effect.gen(function* () {
      const source = writeSource(["review", "triage"]);
      for (const name of ["planner", "writer"]) {
        const root = path.join(source, name);
        fs.mkdirSync(root);
        const native = name === "planner";
        fs.writeFileSync(
          path.join(root, "subagent.json"),
          JSON.stringify({
            owner: "@acme",
            type: "subagent",
            name,
            version: "1.0.0",
            ...(native
              ? { implementations: { codex: { kind: "native", source: "planner.toml" } } }
              : { description: "Write a report", core: { instructions: "core.md" } }),
          }),
        );
        if (native)
          fs.writeFileSync(
            path.join(root, "planner.toml"),
            'name = "planner"\ndescription = "Plan"\ndeveloper_instructions = "Plan changes"\n',
          );
        else fs.writeFileSync(path.join(root, "core.md"), "Write a report.\n");
      }
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["up", "enter"], ["n"]);
      const failure = yield* install(
        source,
        screen,
        setUpFirstUse({ scope: "project", agents: ["codex", "claude-code", "codemaker"] }),
        { type: Option.none(), selectors: {}, all: true },
      ).pipe(Effect.flip);
      expect(failure).toMatchObject({ _tag: "WorkspaceInitializationCancelled" });
      const review = rendered(screen.state).split("Set up project and install")[0];
      expect(review).toContain("Subagent planner unavailable for Claude Code");
      expect(review).not.toContain("Subagents unavailable for Claude Code");
      expect(review).toContain("Subagents unavailable for Codemaker");
      expect(review?.match(/Skills unavailable for Codemaker/gu)).toHaveLength(1);
    }),
  );

  it.effect("lets the person leave unreadable instructions alone or stop before setup", () =>
    Effect.gen(function* () {
      fs.mkdirSync("AGENTS.md");
      const source = writeSource(["review"]);
      const start = (answer: string[]) => {
        const screen = makeTestScreen({ interactive: true });
        screen.state.script.keys.push(["down", "down", "space", "enter"], answer, ["y"]);
        return install(source, screen, setUpFirstUse({ scope: "project", agents: ["codex"] }));
      };

      const error = yield* start(["enter"]).pipe(Effect.flip);
      expect(error).toMatchObject({ detail: "Instruction source must be a file" });
      expect(fs.readdirSync(".")).toEqual(["AGENTS.md"]);

      yield* start(["down", "enter"]);
      expect(JSON.parse(fs.readFileSync("axm.json", "utf8"))).toMatchObject({
        instructionFiles: false,
      });
      expect(fs.statSync("AGENTS.md").isDirectory()).toBe(true);
    }),
  );

  it.effect("writes nothing when the setup plan is declined", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(
        ["down", "down", "space", "enter"],
        agentKeys("codex", "project"),
        ["up", "enter"],
        ["n"],
      );

      const failure = yield* setUpInstall(writeSource(["review"]), screen).pipe(Effect.flip);

      expect(failure).toMatchObject({ _tag: "WorkspaceInitializationCancelled" });
      expect(fs.readdirSync(".")).toEqual([]);
    }),
  );

  it.effect("never starts setup when the selection is cancelled", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["escape"]);

      const failure = yield* setUpInstall(writeSource(["review", "triage"]), screen).pipe(
        Effect.flip,
      );

      expect(failure).toMatchObject({ _tag: "InstallSelectionCancelled" });
      expect(screen.state.script.views).toEqual([expect.stringContaining("Select skills")]);
      expect(fs.readdirSync(".")).toEqual([]);
    }),
  );
});
