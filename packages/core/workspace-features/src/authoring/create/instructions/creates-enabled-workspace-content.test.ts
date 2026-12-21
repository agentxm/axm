import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { RuleManifestSchema } from "@agentxm/extension-model/unstable/rules/manifest-schema";

import { CreateExtension } from "../../index.js";
import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "../../test-support/authoring-workspace.js";

describe("Creating a rule", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("creates editable content and an enabled workspace declaration", () =>
    Effect.gen(function* () {
      const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
      cleanups.push(created.cleanup);

      yield* Effect.gen(function* () {
        const candidate = yield* CreateExtension.prepare({
          type: "rule",
          name: "review",
          owner: Option.none(),
          title: Option.some("Review policy"),
        });
        return yield* CreateExtension.previewOrApply(candidate, applyExecution);
      }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

      const manifest = Schema.decodeUnknownSync(RuleManifestSchema)(
        JSON.parse(created.read("rules/review/rule.json") ?? "null"),
      );
      expect(manifest).toMatchObject({
        owner: "@acme",
        type: "rule",
        name: "review",
        title: "Review policy",
      });
      expect(created.settings()).toMatchObject({ rules: { review: "workspace" } });
      expect(JSON.stringify(created.settings())).not.toContain('"enabled":false');
      expect(created.read("rules/review/src/RULE.md")).toContain("Review policy");
      expect(created.read("AGENTS.md")).toContain("Review policy");
    }),
  );
});
