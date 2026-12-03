import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { authoringTypeFor, writeAuthoringPackage } from "../test-support/authoring-packages.js";
import { ChangeAuthoredVersion, type AuthoredVersionChange } from "./change-authored-version.js";

const minor: AuthoredVersionChange = { _tag: "Increment", rule: "minor" };
const fqn = "@acme/skills/review";
const manifestRelative = "skills/review/skill.json";

describe("Changing an authored version", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** A project workspace authoring the `review` skill at 1.2.3. */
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

  it.effect("a bump preserves manifest fields the schema does not name", () =>
    Effect.gen(function* () {
      const created = authoredWorkspace();
      const manifest = {
        owner: "@acme",
        type: "skill",
        name: "review",
        version: "1.2.3",
        "x-foreign": { keep: [1, 2] },
      };
      created.write(manifestRelative, JSON.stringify(manifest));

      const resolution = yield* Effect.gen(function* () {
        const candidate = yield* ChangeAuthoredVersion.prepare({ fqn, change: minor });
        return yield* ChangeAuthoredVersion.previewOrApply(candidate, applyExecution);
      }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

      expect(deriveOperationOutcome(resolution)).toBe("applied");
      expect(JSON.parse(created.read(manifestRelative) ?? "null")).toEqual({
        ...manifest,
        version: "1.3.0",
      });
    }),
  );

  it.effect("a manifest that moved after prepare refuses the bump", () =>
    Effect.gen(function* () {
      const created = authoredWorkspace();
      const resolution = yield* Effect.gen(function* () {
        const candidate = yield* ChangeAuthoredVersion.prepare({ fqn, change: minor });
        const current = created.read(manifestRelative) ?? "";
        created.write(manifestRelative, current.replace('"1.2.3"', '"2.0.0"'));
        return yield* ChangeAuthoredVersion.previewOrApply(candidate, applyExecution);
      }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

      expect(deriveOperationOutcome(resolution)).toBe("blocked");
      expect(resolution.blocking).toMatchObject({ class: "stale-candidate" });
      expect(JSON.parse(created.read(manifestRelative) ?? "null")).toMatchObject({
        version: "2.0.0",
      });
    }),
  );
});
