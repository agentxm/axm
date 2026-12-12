/**
 * Setup re-observes what can change while a person decides whether to
 * approve its plan, and refuses before writing when it did.
 */

import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { WorkspaceInitializationInteractionTest } from "../testing.js";
import * as nodeFs from "node:fs";
import * as nodePath from "node:path";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { SettingsReader, workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { SetupWorkspace } from "./setup-workspace.js";
import { makeSetupFixture, runSetup, setupWorkspaceTestLayer } from "./test-helpers.js";

/** A lockfile recording one instruction alias AXM wrote earlier. */
const LOCK_WITH_ROWS = `version = 1

[projections.instructions]
contract = 1

[projections.instructions.units."CLAUDE.md"]
gen = "sha256:${"b".repeat(64)}"
output = "sha256:${"a".repeat(64)}"
`;

describe("setup approval window", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "refuses a seed changed during approval without deleting the user's new content",
    () => {
      const fixture = makeSetupFixture({ files: { "CLAUDE.md": "Original instructions\n" } });
      cleanups.push(fixture.cleanup);
      const interaction = WorkspaceInitializationInteractionTest({
        confirmSetupPlan: () =>
          Effect.sync(() => {
            fixture.writeFile("CLAUDE.md", "Edited while deciding\n");
            return true;
          }),
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            yield* runSetup({
              scope: "project",
              nonInteractive: false,
              projectRoot: decodeAbsolutePathSync(fixture.root),
              telemetryEnabled: false,
              agents: ["claude-code"],
            }).pipe(Effect.provide(interaction.layer), Effect.flip);
            expect(fixture.readFile("CLAUDE.md")).toBe("Edited while deciding\n");
            expect(fixture.exists("AGENTS.md")).toBe(false);
            expect(fixture.exists("axm.json")).toBe(false);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest));
    },
  );

  it.effect("preapproved setup rechecks a lockfile changed while presenting the plan", () => {
    const fixture = makeSetupFixture({
      files: { "AGENTS.md": "Team instructions\n", "axm.lock": LOCK_WITH_ROWS },
    });
    cleanups.push(fixture.cleanup);
    const changed = "version = 99\n";
    const interaction = WorkspaceInitializationInteractionTest({
      presentSetupPlan: () => Effect.sync(() => fixture.writeFile("axm.lock", changed)),
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const failure = yield* runSetup({
            scope: "project",
            scopeExplicit: true,
            nonInteractive: false,
            yes: true,
            projectRoot: decodeAbsolutePathSync(fixture.root),
            telemetryEnabled: false,
            agents: ["claude-code"],
          }).pipe(Effect.provide(interaction.layer), Effect.flip);
          expect(interaction.state.presentSetupPlanCalls).toHaveLength(1);
          expect(interaction.state.confirmSetupPlanCalls).toHaveLength(0);
          expect(failure).toMatchObject({ _tag: "LockfileVersionUnsupported" });
          expect(fixture.readFile("axm.lock")).toBe(changed);
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("CLAUDE.md")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest));
  });

  it.effect("refuses a lockfile version changed during approval before writing", () => {
    const fixture = makeSetupFixture({
      files: {
        ".git/HEAD": "ref: refs/heads/main\n",
        "AGENTS.md": "# Team instructions\n",
        "axm.lock": LOCK_WITH_ROWS,
      },
    });
    cleanups.push(fixture.cleanup);
    const newer = "version = 99\n";
    const interaction = WorkspaceInitializationInteractionTest({
      confirmSetupPlan: () =>
        Effect.sync(() => {
          fixture.writeFile("axm.lock", newer);
          return true;
        }),
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const error = yield* runSetup({
            scope: "project",
            scopeExplicit: true,
            nonInteractive: false,
            projectRoot: decodeAbsolutePathSync(fixture.root),
            telemetryEnabled: false,
            agents: ["claude-code"],
          }).pipe(Effect.provide(interaction.layer), Effect.flip);
          expect(interaction.state.confirmSetupPlanCalls).toHaveLength(1);
          expect(error).toMatchObject({ _tag: "LockfileVersionUnsupported" });
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("CLAUDE.md")).toBe(false);
          expect(fixture.readFile("axm.lock")).toBe(newer);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest));
  });
});

it.effect(
  "setup decisions and reporting share selected documents and directories until the next operation",
  () => {
    const fixture = makeSetupFixture({
      files: {
        "axm.json": JSON.stringify({ agents: ["claude-code"], instructionFiles: false }),
        "axm.lock": "version = 1\n",
        ".claude/agents/one.md": "First agent\n",
      },
    });
    const projectRoot = decodeAbsolutePathSync(nodeFs.realpathSync(fixture.root));
    const settingsPath = nodePath.join(projectRoot, "axm.json");
    const directory = nodePath.join(projectRoot, ".claude", "agents");
    let listings = 0;
    let reads = 0;
    const port = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const live = yield* FileSystem.FileSystem;
        return FileSystem.make({
          ...live,
          readFile: (file) =>
            Effect.suspend(() => {
              if (file === settingsPath) reads++;
              return live.readFile(file);
            }),
          readDirectory: (dir, options) =>
            Effect.suspend(() => {
              if (dir === directory) listings++;
              return live.readDirectory(dir, options);
            }),
        });
      }),
    ).pipe(Layer.provideMerge(NativePlatformTest));
    const request = {
      scope: "project",
      scopeExplicit: true,
      nonInteractive: true,
      preview: true,
      projectRoot,
      telemetryEnabled: false,
    } as const;
    const program = Effect.gen(function* () {
      const candidate = yield* SetupWorkspace.prepare(request);
      if (candidate._tag === "ApprovalRequired")
        return yield* Effect.die("Expected a preview candidate");
      const reader = yield* SettingsReader;
      const inspect = workspaceQuery(
        Effect.gen(function* () {
          const [transition, settings] = yield* Effect.all(
            [SetupWorkspace.previewOrApply(candidate), reader.settings],
            { concurrency: 2 },
          );
          expect(transition.settings).toEqual(settings);
          const report = SetupWorkspace.report({
            candidate,
            transition,
            bundledSkill: { installed: false, version: "0.0.0" },
          });
          const [first, second] = yield* Effect.all([report, report], { concurrency: 2 });
          expect(first).toEqual(second);
          return first;
        }),
      );
      reads = 0;
      const initial = yield* inspect;
      expect(initial.agents.map((agent) => agent.id)).toEqual(["claude-code"]);
      expect(JSON.stringify(initial.subagentFiles)).toContain("one.md");
      expect({ reads, listings }).toEqual({ reads: 1, listings: 1 });
      fixture.writeFile(
        "axm.json",
        JSON.stringify({ agents: ["claude-code", "codex"], instructionFiles: false }),
      );
      fixture.writeFile(".claude/agents/two.md", "Second agent\n");
      const changed = yield* inspect;
      expect(changed.agents.map((agent) => agent.id)).toEqual(["claude-code", "codex"]);
      expect(JSON.stringify(changed.subagentFiles)).toContain("two.md");
      expect({ reads, listings }).toEqual({ reads: 2, listings: 2 });
    }).pipe(Effect.provide(setupWorkspaceTestLayer(request)));
    return fixture
      .provide(program)
      .pipe(Effect.provide(port), Effect.ensuring(Effect.sync(fixture.cleanup)));
  },
);

it.effect("a setup candidate cannot use another workspace's documents or mutation scope", () => {
  const selected = makeSetupFixture({
    files: { "axm.json": JSON.stringify({ owner: "@selected", instructionFiles: false }) },
  });
  const other = makeSetupFixture({
    files: { "axm.json": JSON.stringify({ owner: "@other", instructionFiles: false }) },
  });
  const options = (root: string) =>
    ({
      scope: "project",
      scopeExplicit: true,
      projectRoot: decodeAbsolutePathSync(nodeFs.realpathSync(root)),
      nonInteractive: true,
      yes: true,
      agents: ["claude-code"],
      telemetryEnabled: false,
    }) as const;
  const before = [selected.snapshot(), other.snapshot()];
  const program = Effect.gen(function* () {
    const candidate = yield* SetupWorkspace.prepare(options(other.root));
    if (candidate._tag === "ApprovalRequired") return yield* Effect.die("Expected candidate");
    const failure = yield* SetupWorkspace.previewOrApply(candidate).pipe(Effect.flip);
    expect(failure).toMatchObject({
      category: "validation",
      detail: "Setup candidate belongs to a different workspace",
    });
    expect([selected.snapshot(), other.snapshot()]).toEqual(before);
  }).pipe(Effect.provide(setupWorkspaceTestLayer(options(selected.root))));
  return selected.provide(program).pipe(
    Effect.provide(NativePlatformTest),
    Effect.ensuring(
      Effect.sync(() => {
        selected.cleanup();
        other.cleanup();
      }),
    ),
  );
});

it.effect(
  "setup discovers an instruction source added after publishing the selected settings",
  () => {
    const fixture = makeSetupFixture({ files: { "team/keep": "" } });
    const projectRoot = decodeAbsolutePathSync(nodeFs.realpathSync(fixture.root));
    const settings = nodePath.join(projectRoot, "axm.json");

    let published = false;
    const port = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        return FileSystem.make({
          ...fs,
          rename: (from, to) =>
            fs.rename(from, to).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (to === settings && !published) {
                    expect(fixture.exists("team/AGENTS.md")).toBe(false);
                    expect(fixture.exists("team/CLAUDE.md")).toBe(false);
                    published = true;
                    fixture.writeFile("team/AGENTS.md", "Team instructions added during setup\n");
                  }
                }),
              ),
            ),
        });
      }),
    ).pipe(Layer.provideMerge(NativePlatformTest));
    return fixture
      .provide(
        Effect.gen(function* () {
          yield* runSetup({
            scope: "project",
            scopeExplicit: true,
            projectRoot,
            agents: ["claude-code"],
            instructions: { fileName: "AGENTS.md" },
            yes: true,
            nonInteractive: true,
            telemetryEnabled: false,
          });
          expect(published).toBe(true);
          expect(fixture.readFile("team/CLAUDE.md")).toBe("Team instructions added during setup\n");
        }),
      )
      .pipe(Effect.provide(port), Effect.ensuring(Effect.sync(fixture.cleanup)));
  },
);

it.effect(
  "unattended instruction choice and alias prediction consume the same source bytes after probing the filesystem",
  () => {
    const fixture = makeSetupFixture({ files: { "TEAM.md": "First team instructions\n" } });
    const root = nodeFs.realpathSync(fixture.root);
    const selected = nodePath.join(root, "TEAM.md");
    let reads = 0;
    const port = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        return FileSystem.make({
          ...fs,
          readFile: (name) =>
            Effect.suspend(() => {
              if (name === selected) reads++;
              return fs.readFile(name);
            }),
        });
      }),
    ).pipe(Layer.provideMerge(NativePlatformTest));
    return fixture
      .provide(
        Effect.gen(function* () {
          const request = {
            scope: "project",
            scopeExplicit: true,
            projectRoot: decodeAbsolutePathSync(root),
            agents: ["claude-code"],
            instructions: { fileName: "TEAM.md" },
            yes: true,
            nonInteractive: true,
            telemetryEnabled: false,
          } as const;
          const preview = yield* runSetup({ ...request, preview: true });
          expect(
            "transition" in preview &&
              preview.transition.plan?.some((row) => row.target === "CLAUDE.md"),
          ).toBe(true);
          expect(reads).toBe(1);
          expect(fixture.exists("CLAUDE.md")).toBe(false);
          fixture.writeFile("TEAM.md", "Revised team instructions\n");
          yield* runSetup(request);
          expect(fixture.readFile("CLAUDE.md")).toBe("Revised team instructions\n");
        }),
      )
      .pipe(Effect.provide(port), Effect.ensuring(Effect.sync(fixture.cleanup)));
  },
);
