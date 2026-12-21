import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { KnowledgeManifestSchema } from "@agentxm/extension-model/unstable/knowledge";

import { CreateExtension } from "../../index.js";
import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "../../test-support/authoring-workspace.js";

describe("Creating a knowledge bundle", () => {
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
          type: "knowledge",
          name: "review",
          owner: Option.none(),
          description: Option.some("Workspace handbook"),
        });
        return yield* CreateExtension.previewOrApply(candidate, applyExecution);
      }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

      const manifest = Schema.decodeUnknownSync(KnowledgeManifestSchema)(
        JSON.parse(created.read("knowledge/review/knowledge.json") ?? "null"),
      );
      expect(manifest).toMatchObject({
        owner: "@acme",
        type: "knowledge",
        name: "review",
        format: { name: "okf", version: "0.2" },
        bundleRoot: "src",
        description: "Workspace handbook",
      });
      expect(created.settings()).toMatchObject({ knowledge: { review: "workspace" } });
      expect(JSON.stringify(created.settings())).not.toContain('"enabled":false');
      expect(created.read("knowledge/review/src/index.md")).toContain("okf_version");
    }),
  );
});
