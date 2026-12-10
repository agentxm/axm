import * as fs from "node:fs";
import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Tracer from "effect/Tracer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";

import { applyActivation } from "../../activation/test-helpers.js";
import { DisableExtension } from "../../activation/set-activation.js";
import { readSettings } from "../../install/test-helpers.js";
import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../../testing/install-world.js";
import { UninstallExtensions } from "../uninstall-extensions.js";
import { applyUninstall, previewUninstall, uninstallRequest } from "../test-helpers.js";

/**
 * What a settled pack removal withdraws.
 *
 * A pack owns its members only as long as no other route reaches them, and a
 * selector may name one pack, a glob, or nothing at all. Each of those is
 * observable only in what the workspace holds afterwards, so these run the
 * real closure against a `file://` Registry and a real project.
 */
describe("pack removal", () => {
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

  const installPack = (source: string) =>
    applyInstallAcceptingExecutionChanges(
      installRequest({ type: "pack", subject: { kind: "source", source } }),
    );

  const removePack = (selector: string) =>
    applyUninstall(uninstallRequest({ type: "pack", selector }));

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

  it.effect("retains an exclusive MCP registration when its last Pack route leaves", () => {
    const { workspace, registry } = world();
    registry.writeMcp("context", [{ version: "1.0.0" }]);
    registry.writePack("toolkit", [
      { version: "1.0.0", dependencies: { "@acme/mcps/context": "^1.0.0" } },
    ]);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack("@acme/packs/toolkit");
          const native = workspace.readFile(".mcp.json");
          const preview = yield* previewUninstall(
            uninstallRequest({ type: "pack", selector: "toolkit" }),
          );
          expect(preview.units.flatMap((unit) => unit.artifact?.executionChanges ?? [])).toEqual(
            [],
          );
          expect(preview.units.flatMap((unit) => unit.artifact?.references ?? [])).toContainEqual(
            expect.objectContaining({
              path: ".mcp.json",
              state: "retained",
              reason: expect.stringContaining("execution may remain active"),
            }),
          );
          const result = yield* removePack("toolkit");
          expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
          expect(workspace.readFile(".mcp.json")).toBe(native);
          expect(workspace.readFile("axm.lock")).not.toContain("context");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "refuses Pack retirement while its retained Hook invokes package code, then allows explicit disable",
    () => {
      const { workspace, registry } = world();
      registry.writeHook("guard", [{ version: "1.0.0" }]);
      registry.writePack("toolkit", [
        { version: "1.0.0", dependencies: { "@acme/hooks/guard": "^1.0.0" } },
      ]);
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* installPack("@acme/packs/toolkit");
            const before = workspace.snapshot();
            const failure = yield* previewUninstall(
              uninstallRequest({ type: "pack", selector: "toolkit" }),
            ).pipe(Effect.flip);
            expect(JSON.stringify(failure)).toContain("retained native registrations reference");
            expect(workspace.snapshot()).toEqual(before);
            yield* applyActivation({ type: "hook", name: "guard", enabled: false });
            const result = yield* removePack("toolkit");
            expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
            expect(workspace.readFile(".claude/settings.json")).not.toContain("guard/src/");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect.each([false, true])(
    "checks native use of the admitted Pack immediately before retirement, registration added: %s",
    (addReference) => {
      const { workspace, registry } = world();
      registry.writePack("toolkit", [{ version: "1.0.0", dependencies: {} }]);
      const root = fileRegistryPackagePath(registry, "packs", "toolkit");
      const native = JSON.stringify({
        mcpServers: { external: { command: nodePath.join(workspace.root, root, "tool") } },
      });
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* installPack("@acme/packs/toolkit");
            const manifest = workspace.readFile(nodePath.join(root, "pack.json"));
            const stages: string[] = [];
            const tracer = Tracer.make({
              span(options) {
                if (
                  options.name === "PackManager.prepareUninstall" ||
                  options.name === "PackManager.materializeUninstall"
                ) {
                  stages.push(options.name);
                  if (addReference && options.name === "PackManager.materializeUninstall")
                    workspace.writeFile(".mcp.json", native);
                }
                return new Tracer.NativeSpan(options);
              },
            });
            const resolution = yield* removePack("toolkit").pipe(
              Effect.withTracer(tracer),
              Effect.withTracerEnabled(true),
            );
            expect(stages).toEqual([
              "PackManager.prepareUninstall",
              "PackManager.materializeUninstall",
            ]);
            if (addReference) {
              expect(JSON.stringify(resolution)).toContain(
                "native registrations still reference it",
              );
              expect(workspace.readFile(nodePath.join(root, "pack.json"))).toBe(manifest);
              expect(workspace.readFile(".mcp.json")).toBe(native);
              expect(workspace.readFile("axm.lock")).toContain("toolkit");
            } else {
              expect(deriveOperationOutcome(resolution)).toBe("applied");
              expect(fs.existsSync(nodePath.join(workspace.root, root))).toBe(false);
              expect(workspace.readFile("axm.lock")).not.toContain("toolkit");
            }
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("withdraws a workspace-authored pack and leaves its package", () => {
    const created = world({ packs: { toolkit: { source: "workspace", enabled: true } } });
    const { workspace } = created;
    writeAuthoredPack(workspace.root, "toolkit");
    return workspace
      .provide(
        Effect.gen(function* () {
          const resolution = yield* removePack("toolkit");

          expect(deriveOperationOutcome(resolution)).toBe("applied");
          expect(JSON.stringify(readSettings(workspace))).not.toContain("toolkit");
          // The author wrote the package; withdrawing the declaration never
          // deletes it.
          expect(workspace.readFile(nodePath.join("packs", "toolkit", "pack.json"))).toContain(
            "toolkit",
          );
          expect(workspace.readFile(nodePath.join("packs", "toolkit", "README.md"))).toBe(
            "# toolkit\n",
          );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("does not remove a same-name pack owned by someone else", () => {
    const created = world({ packs: { toolkit: { source: "workspace", enabled: true } } });
    const { workspace } = created;
    writeAuthoredPack(workspace.root, "toolkit");
    return workspace
      .provide(
        Effect.gen(function* () {
          const before = workspace.snapshot();

          const resolution = yield* removePack("@other/packs/toolkit");

          expect(deriveOperationOutcome(resolution)).toBe("no-op");
          expect(JSON.stringify(readSettings(workspace))).toContain("toolkit");
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("expands a glob to every matching pack and leaves the rest", () => {
    const created = world();
    const { workspace, registry } = created;
    for (const name of ["acme-tools", "acme-utils", "other-pack"]) {
      registry.writePack(name, [{ version: "1.0.0", dependencies: {} }]);
    }
    return workspace
      .provide(
        Effect.gen(function* () {
          for (const name of ["acme-tools", "acme-utils", "other-pack"]) {
            yield* installPack(`@acme/packs/${name}`);
          }

          yield* removePack("acme-*");

          const lockfile = workspace.readFile("axm.lock");
          expect(lockfile).not.toContain("acme-tools");
          expect(lockfile).not.toContain("acme-utils");
          expect(lockfile).toContain("other-pack");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("preserves a member the workspace desires as a disabled direct entry", () => {
    const created = world();
    const { workspace, registry } = created;
    registry.writeSkill("promoted", [{ version: "1.0.0", body: "Promoted guidance." }]);
    registry.writePack("toolkit", [
      { version: "1.0.0", dependencies: { "@acme/skills/promoted": "^1.0.0" } },
    ]);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* installPack("@acme/packs/toolkit");
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: "@acme/skills/promoted" },
            }),
          );
          yield* DisableExtension.prepare({
            type: "skill",
            name: "promoted",
          }).pipe(
            Effect.flatMap((candidate) =>
              candidate._tag === "Unchanged"
                ? Effect.void
                : DisableExtension.previewOrApply(candidate, preapprovedPlanExecution),
            ),
          );
          expect(JSON.stringify(readSettings(workspace))).toContain('"enabled":false');

          yield* removePack("toolkit");

          // The direct route survives its pack, with the activation it carried.
          const directAfter = JSON.stringify(readSettings(workspace));
          expect(directAfter).toContain("promoted");
          expect(directAfter).toContain('"enabled":false');
          expect(workspace.readFile("axm.lock")).toContain("promoted");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("refuses the candidate when the missing manifest reappears before apply", () => {
    const created = world({ packs: { toolkit: { source: "workspace", enabled: true } } });
    const { workspace } = created;
    writeAuthoredPack(workspace.root, "toolkit");
    const manifest = nodePath.join(workspace.root, "packs", "toolkit", "pack.json");
    const restored = fs.readFileSync(manifest, "utf8");
    fs.rmSync(manifest);
    return workspace
      .provide(
        Effect.gen(function* () {
          const candidate = yield* UninstallExtensions.prepare(
            uninstallRequest({ type: "pack", selector: "toolkit" }),
          );
          const before = workspace.snapshot();
          fs.writeFileSync(manifest, restored);

          const resolution = yield* UninstallExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          );

          expect(deriveOperationOutcome(resolution)).toBe("blocked");
          expect(resolution.blocking).toMatchObject({ class: "stale-candidate" });
          expect(JSON.stringify(readSettings(workspace))).toContain("toolkit");
          expect(workspace.snapshot()["axm.lock"]).toBe(before["axm.lock"]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
