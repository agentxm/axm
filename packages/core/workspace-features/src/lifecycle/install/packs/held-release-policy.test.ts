/**
 * A Pack whose only member release is still inside the minimum release age
 * has nothing eligible to select. A targeted Pack install declares
 * `preserve-or-block`, so with no accepted graph to preserve it refuses
 * before any write and reports the held member.
 */

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import {
  installRequest,
  makeInstallWorld,
  previewInstall,
} from "../../../testing/install-world.js";

const PACK_FQN = "@acme/packs/toolkit";
const MEMBER_FQN = "@acme/skills/fresh";

describe("Held Pack members follow the operation's declared policy", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("a targeted Pack install withholds the unaged member and refuses", () => {
    const { workspace, registry, cleanup } = makeInstallWorld();
    cleanups.push(cleanup);
    registry.writeSkill("fresh", [
      { version: "1.0.0", body: "Fresh guidance.", published: new Date().toISOString() },
    ]);
    registry.writePack("toolkit", [{ version: "1.0.0", dependencies: { [MEMBER_FQN]: "^1.0.0" } }]);
    return workspace
      .provide(
        Effect.gen(function* () {
          const before = workspace.snapshot();

          const resolution = yield* previewInstall(
            installRequest({ type: "pack", subject: { kind: "source", source: PACK_FQN } }),
          );

          expect(deriveOperationOutcome(resolution)).toBe("blocked");
          expect(resolution.releaseAge?.holdbacks).toEqual([
            expect.objectContaining({
              reason: "minimum-release-age",
              target: MEMBER_FQN,
              dependencyPath: [PACK_FQN, MEMBER_FQN],
              candidateVersion: "1.0.0",
            }),
          ]);
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
