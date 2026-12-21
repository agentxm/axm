import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  countUnitStates,
  deriveOperationOutcome,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";

import { readSettings } from "../install/test-helpers.js";
import { applyInstall, installRequest } from "../../testing/install-world.js";
import { makePackWorld, previewUnpack, type PackWorld } from "./test-helpers.js";

// Route flag grammar (`--preview` accepted, `--yes` unrecognized) is owned by
// cli/preview-uses-the-canonical-flag and
// cli/confirmation-flags-have-a-supported-purpose, which sweep every route
// from the command-route allocation.

const PACK = "toolkit";
const MEMBER = "member-skill";

describe("Pack unpack preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  /** A workspace with one Registry pack and its member skill installed. */
  const installedPack = (world: PackWorld) =>
    Effect.gen(function* () {
      world.registry.writeSkill(MEMBER, [{ version: "1.0.0", body: "Member guidance." }]);
      world.registry.writePack(PACK, [
        { version: "1.0.0", dependencies: { [`@acme/skills/${MEMBER}`]: "^1.0.0" } },
      ]);
      yield* applyInstall(
        installRequest({
          type: "pack",
          subject: { kind: "source", source: `@acme/packs/${PACK}` },
        }),
      );
      expect(readSettings(world.workspace)).toMatchObject({
        packs: { [PACK]: expect.anything() },
      });
    });

  it.effect("a previewed unpack of an installed pack changes no protected state", () => {
    const world = makePackWorld(cleanups);
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* installedPack(world);
          const settingsBefore = JSON.stringify(readSettings(world.workspace));
          const before = world.workspace.snapshot();

          const resolution = yield* previewUnpack({ name: PACK });

          expect(deriveOperationOutcome(resolution)).toBe("previewed");
          expect(countUnitStates(resolution.units).committed).toBe(0);
          expect(resolution.units).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                label: expect.stringContaining(PACK),
                state: "ready",
              }),
            ]),
          );
          expect(world.workspace.snapshot()).toEqual(before);
          expect(JSON.stringify(readSettings(world.workspace))).toBe(settingsBefore);
          expect(world.workspace.readFile("axm.lock")).toContain(PACK);
          expect(world.workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "a previewed unpack of an unconfigured pack reports the failure and changes nothing",
    () => {
      const world = makePackWorld(cleanups);
      return world.workspace
        .provide(
          Effect.gen(function* () {
            yield* installedPack(world);
            const before = world.workspace.snapshot();

            const failure = yield* previewUnpack({ name: "absent-pack" }).pipe(Effect.flip);

            expect(failure).toBeInstanceOf(OperationRefused);
            if (failure instanceof OperationRefused) {
              expect(failure.category).toBe("not_found");
              expect(failure.detail).toContain("absent-pack");
            }
            expect(world.workspace.snapshot()).toEqual(before);
            expect(world.workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
