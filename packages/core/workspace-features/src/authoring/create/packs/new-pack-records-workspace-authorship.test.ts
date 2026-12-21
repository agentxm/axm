import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { PackManifestSchema } from "@agentxm/extension-model/unstable/packs/manifest-schema";

import { CreateExtension } from "../../index.js";
import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "../../test-support/authoring-workspace.js";

describe("Creating a workspace-authored pack", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("records workspace authorship with an empty dependency graph", () =>
    Effect.gen(function* () {
      const created = makeAuthoringWorkspace({ owner: "@acme", agents: [] });
      cleanups.push(created.cleanup);

      yield* Effect.gen(function* () {
        const candidate = yield* CreateExtension.prepare({
          type: "pack",
          name: "toolkit",
          owner: Option.none(),
        });
        return yield* CreateExtension.previewOrApply(candidate, applyExecution);
      }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

      expect(created.settings()).toMatchObject({ packs: { toolkit: "workspace" } });
      const manifest = Schema.decodeUnknownSync(PackManifestSchema)(
        JSON.parse(created.read("packs/toolkit/pack.json") ?? "null"),
      );
      expect(manifest).toMatchObject({
        owner: "@acme",
        type: "pack",
        name: "toolkit",
        dependencies: {},
      });
      // Workspace authorship is settings-authoritative: no accepted external
      // resolution exists for the authored pack.
      expect(created.read("axm.lock") ?? "").not.toContain("toolkit");
    }),
  );
});
