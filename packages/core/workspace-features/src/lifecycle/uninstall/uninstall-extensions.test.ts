import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { previewUninstall, uninstallRequest } from "./test-helpers.js";

describe("Uninstall of acquired content that no longer verifies", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("plans to keep and report an edited Knowledge bundle instead of removing it", () => {
    const created = makeInstallWorld();
    cleanups.push(created.cleanup);
    const { workspace, registry } = created;
    registry.writeKnowledge("guide", [{ version: "1.0.0", body: "# guide\n" }]);
    const packagePath = fileRegistryPackagePath(registry, "knowledge", "guide");
    const document = nodePath.join(workspace.root, packagePath, "src", "index.md");
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "knowledge",
              subject: { kind: "source", source: "@acme/knowledge/guide" },
            }),
          );
          fs.appendFileSync(document, "Local edit.\n");
          const preview = yield* previewUninstall(
            uninstallRequest({ type: "knowledge", selector: "guide" }),
          );
          const artifacts = preview.units.map((unit) => unit.artifact);
          expect(artifacts.flatMap((artifact) => artifact?.references ?? [])).toContainEqual(
            expect.objectContaining({ path: packagePath, state: "unknown" }),
          );
          expect(
            artifacts
              .flatMap((artifact) => artifact?.targets ?? [])
              .filter((target) => target.path === packagePath),
          ).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
