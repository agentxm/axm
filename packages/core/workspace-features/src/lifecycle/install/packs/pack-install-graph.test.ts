import { fileRegistryPackagePath } from "../../../testing/install-world.js";
import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { readSettings } from "../test-helpers.js";
import {
  applyInstall,
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
  previewInstall,
  type InstallWorld,
} from "../../../testing/install-world.js";

/**
 * What the settled pack graph does once the grammar is read.
 *
 * These run the real closure against a `file://` Registry and a real project,
 * because a pack transition is only observable in what the workspace holds
 * afterwards: which authority refused to be replaced, and which intent it
 * recorded.
 */
describe("pack install graph", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const world = (settings?: Readonly<Record<string, unknown>>): InstallWorld => {
    const created = makeInstallWorld(settings === undefined ? {} : { settings });
    cleanups.push(created.cleanup);
    return created;
  };

  const packRequest = (source: string) =>
    installRequest({ type: "pack", subject: { kind: "source", source } });

  /** A pack authored in the project, as `axm packs new` leaves one. */
  const writeAuthoredPack = (root: string, name: string): void => {
    const directory = nodePath.join(root, "packs", name);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(nodePath.join(directory, "README.md"), `# ${name}\n`);
    fs.writeFileSync(
      nodePath.join(directory, "pack.json"),
      `${JSON.stringify(
        {
          owner: "@acme",
          type: "pack",
          name,
          version: "1.0.0",
          description: `The ${name} pack.`,
          dependencies: {},
        },
        null,
        2,
      )}\n`,
    );
  };

  it.effect("hard-blocks a Registry install over workspace pack authority", () => {
    const created = world({ packs: { toolkit: { source: "workspace", enabled: true } } });
    const { workspace, registry } = created;
    writeAuthoredPack(workspace.root, "toolkit");
    registry.writePack("toolkit", [{ version: "1.0.0", dependencies: {} }]);
    return workspace
      .provide(
        Effect.gen(function* () {
          const before = workspace.snapshot();

          const resolution = yield* applyInstallAcceptingExecutionChanges(
            packRequest("@acme/packs/toolkit"),
          );

          expect(deriveOperationOutcome(resolution)).toBe("blocked");
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("reports every unusable workspace member without falling back to the Registry", () => {
    const created = world({
      skills: { alpha: "workspace", beta: "workspace" },
    });
    const { workspace, registry } = created;
    // Neither workspace skill has a package, so both are unusable. The
    // Registry does publish them, and the plan must still refuse rather than
    // quietly replacing the authority the workspace declared.
    registry.writeSkill("alpha", [{ version: "1.0.0", body: "Alpha." }]);
    registry.writeSkill("beta", [{ version: "1.0.0", body: "Beta." }]);
    registry.writePack("toolkit", [
      {
        version: "1.0.0",
        dependencies: { "@acme/skills/alpha": "^1.0.0", "@acme/skills/beta": "^1.0.0" },
      },
    ]);
    return workspace
      .provide(
        Effect.gen(function* () {
          const resolution = yield* previewInstall(packRequest("@acme/packs/toolkit"));

          expect(deriveOperationOutcome(resolution)).toBe("blocked");
          const details = (resolution.riskConditions ?? []).map((condition) => condition.detail);
          expect(details).toHaveLength(2);
          expect(details.join("\n")).toContain("alpha");
          expect(details.join("\n")).toContain("beta");
          expect(workspace.exists(fileRegistryPackagePath(registry, "skills", "alpha"))).toBe(
            false,
          );
          expect(workspace.exists(fileRegistryPackagePath(registry, "skills", "beta"))).toBe(false);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("persists the version constraint the source named", () => {
    const created = world();
    const { workspace, registry } = created;
    registry.writePack("toolkit", [{ version: "1.0.0", dependencies: {} }]);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstall(packRequest("@acme/packs/toolkit@^1.0.0"));

          expect(JSON.stringify(readSettings(workspace))).toContain("^1.0.0");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
