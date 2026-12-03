import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
  type AuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { authoringTypeFor, writeAuthoringPackage } from "../test-support/authoring-packages.js";
import { ChangeAuthoredVersion, type AuthoredVersionChange } from "./change-authored-version.js";

export const specification = defineSpecification({
  requirement: "cli/version/changes-only-the-authored-manifest-version",
  title: "Version changes the selected authored manifest while preserving other content",
  statement:
    "When a person requests a supported version change for a workspace-authored extension, AXM shall update only that package manifest version to the requested semantic version, preserve other manifest fields and files, and leave bytes unchanged when the requested version is already current.",
  class: "functional",
  role: "experience",
  goals: ["authoring-and-creation", "workspace-intent-fidelity"],
  methods: ["example", "decision-table"],
  boundary: "platform",
  boundaryRationale:
    "The version write runs inside the workspace transaction the use case opens, so a real project directory shows which bytes moved: the one manifest field, and nothing else in the package, the settings, or the lockfile.",
  derivedFrom: ["apps/cli/src/root/version/command.ts"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Editing authored package versions", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** A project workspace authoring one skill at 1.2.3. */
  const authoredWorkspace = () => {
    const created = makeAuthoringWorkspace({ owner: "@acme", agents: [] });
    cleanups.push(created.cleanup);
    created.writeSettings({
      owner: "@acme",
      agents: [],
      skills: { review: { source: "workspace" } },
    });
    writeAuthoringPackage(created.root, authoringTypeFor("skill"), "review", { parent: "skills" });
    return created;
  };

  const changeVersion = (created: AuthoringWorkspace, change: AuthoredVersionChange) =>
    Effect.gen(function* () {
      const candidate = yield* ChangeAuthoredVersion.prepare({
        fqn: "@acme/skills/review",
        change,
      });
      return yield* ChangeAuthoredVersion.previewOrApply(candidate, applyExecution);
    }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

  it.effect("a minor bump changes a skill's version and nothing else", () =>
    Effect.gen(function* () {
      const created = authoredWorkspace();
      const authored = "skills/review";
      const manifestBefore: unknown = JSON.parse(created.read(`${authored}/skill.json`) ?? "null");
      const packageBefore = Object.fromEntries(
        Object.entries(created.snapshot(authored)).filter(
          ([relative]) => relative !== "skill.json",
        ),
      );
      const settingsBefore = created.read("axm.json");
      const lockBefore = created.lockfileText();

      const resolution = yield* changeVersion(created, { _tag: "Increment", rule: "minor" });

      expect(deriveOperationOutcome(resolution)).toBe("applied");
      expect(JSON.parse(created.read(`${authored}/skill.json`) ?? "null")).toEqual({
        ...(typeof manifestBefore === "object" && manifestBefore !== null ? manifestBefore : {}),
        version: "1.3.0",
      });
      expect(
        Object.fromEntries(
          Object.entries(created.snapshot(authored)).filter(
            ([relative]) => relative !== "skill.json",
          ),
        ),
      ).toEqual(packageBefore);
      expect(created.read("axm.json")).toBe(settingsBefore);
      expect(created.lockfileText()).toBe(lockBefore);
    }),
  );

  it.effect("set produces 0.5.0-beta.2", () =>
    Effect.gen(function* () {
      const created = authoredWorkspace();

      yield* changeVersion(created, { _tag: "Exact", version: "0.5.0-beta.2" });

      expect(JSON.parse(created.read("skills/review/skill.json") ?? "null")).toMatchObject({
        version: "0.5.0-beta.2",
      });
    }),
  );

  it.effect("setting the current version preserves exact bytes and reports no change", () =>
    Effect.gen(function* () {
      const created = authoredWorkspace();
      const before = created.snapshot();

      const resolution = yield* changeVersion(created, { _tag: "Exact", version: "1.2.3" });

      expect(deriveOperationOutcome(resolution)).toBe("no-op");
      expect(resolution.units).toEqual([
        expect.objectContaining({ label: "@acme/skills/review", state: "unchanged" }),
      ]);
      expect(created.snapshot()).toEqual(before);
    }),
  );
});
