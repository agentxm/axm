import * as fs from "node:fs";
import * as path from "node:path";

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { makeSetupSpecContext } from "../../test-support/setup-harness.js";
import { snapshotTree } from "@agentxm/test-support";
import { WorkspaceInitializationInteractionLive } from "../../workspace-initialization-interaction-live.js";
import { rendered } from "../../test-support/test-screen.js";
import { handleInit } from "../init.js";

export const specification = defineSpecification({
  requirement: "cli/setup/initializes-selected-workspace",
  title: "axm init initializes the selected workspace",
  statement:
    "When axm init is approved for an uninitialized directory, AXM shall create the selected workspace settings, lockfile, and bundled AXM skill for the chosen agents while preserving other scopes and requiring an explicit affirmative answer to proceed interactively without agents.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "agent-interoperability"],
  boundary: "platform",
  boundaryRationale:
    "Creating the settings document and lockfile belongs to the configuration feature while the bundled official skill travels with the executable, so the application layer that composes both is the lowest layer at which one initialization produces all three; the artifacts it writes are files in a real directory.",
  methods: ["example"],
  derivedFrom: ["cli/setup/unattended-apply-requires-explicit-intent"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Workspace initialization", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("declines an empty agent set on Enter and accepts it on explicit approval", () => {
    const context = makeSetupSpecContext();
    cleanups.push(context.cleanup);
    const run = handleInit({
      scope: "project",
      instructions: { fileName: "AGENTS.md" },
    }).pipe(
      Effect.provide(Layer.provideMerge(WorkspaceInitializationInteractionLive, context.layer)),
    );
    return Effect.gen(function* () {
      const before = snapshotTree(context.root);
      yield* run;
      expect(rendered(context.rendererState)).toContain("Initialize without agents?");
      expect(snapshotTree(context.root)).toEqual(before);
      context.rendererState.script.keys.push(["enter"], ["y"]);
      yield* run;
      const settings: unknown = JSON.parse(
        fs.readFileSync(path.join(context.root, "axm.json"), "utf8"),
      );
      expect(settings).toMatchObject({ agents: [] });
      expect(context.exists("AGENTS.md")).toBe(false);
      expect(rendered(context.rendererState)).toMatch(/AGENTS\.md +deferred/u);
    });
  });

  for (const scope of ["project", "user"] as const) {
    it.effect(scope, () => {
      const context = makeSetupSpecContext({ machine: true });
      cleanups.push(context.cleanup);
      // The scope this run does not select must come out of it untouched.
      const otherRoot = scope === "project" ? context.home : context.root;
      fs.writeFileSync(path.join(otherRoot, "keep.txt"), "Unrelated scope content");
      const beforeOther = snapshotTree(otherRoot);

      return Effect.gen(function* () {
        yield* handleInit({ scope, scopeExplicit: true, agents: ["claude-code"], yes: true });

        const workspaceRoot = scope === "project" ? context.root : context.userWorkspaceRoot;
        const settings: unknown = JSON.parse(
          fs.readFileSync(path.join(workspaceRoot, "axm.json"), "utf8"),
        );
        expect(settings).toMatchObject({
          agents: ["claude-code"],
          skills: { axm: { source: "workspace", origin: "bundled" } },
        });
        expect(fs.readFileSync(path.join(workspaceRoot, "axm.lock"), "utf8")).toContain(
          "version = 1\n",
        );
        expect(
          fs.existsSync(
            path.join(
              workspaceRoot,
              "agent_extensions/registry.agentxm.ai/@agentxm/skills/axm/src/SKILL.md",
            ),
          ),
        ).toBe(true);
        expect(snapshotTree(otherRoot)).toEqual(beforeOther);
        expect(context.rendererState.results.at(-1)).toMatchObject({
          result: { status: "initialized", changed: true, defaultSkillInstalled: true, scope },
        });
      }).pipe(Effect.provide(context.layer));
    });
  }
});
