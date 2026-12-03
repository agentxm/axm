import { fileRegistryPackagePath } from "../testing/install-world.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import * as Option from "effect/Option";
import { LockfileReader } from "@agentxm/workspace-kernel/workspace-state";
import {
  applySync,
  applySyncAcceptingExecutionChanges,
  expectResolved,
  syncRequest,
} from "../testing/sync-fixture.js";
import { makeInstallWorld } from "../testing/install-world.js";

/** Two configured Packs that each contribute one Rule to the shared `AGENTS.md`. */
const twoRulePacks = () => {
  const world = makeInstallWorld({
    settings: {
      instructionFiles: {},
      packs: { first: "@acme/packs/first", second: "@acme/packs/second" },
    },
  });
  for (const [pack, member] of [
    ["first", "alpha"],
    ["second", "beta"],
  ] as const) {
    world.registry.writeRule(member, [{ version: "1.0.0", body: `Guidance ${member}` }]);
    world.registry.writePack(pack, [
      { version: "1.0.0", dependencies: { [`@acme/rules/${member}`]: "*" } },
    ]);
  }
  return world;
};

describe("Configured reconciliation preflight the complete selected aggregate contributor set", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("sync prepares rule contributors from two fresh Packs", () => {
    const { workspace, registry, cleanup } = twoRulePacks();
    cleanups.push(cleanup);
    return workspace
      .provide(
        Effect.gen(function* () {
          const result = expectResolved(yield* applySyncAcceptingExecutionChanges(syncRequest()));
          expect(deriveOperationOutcome(result)).toBe("applied");
          // Shared native output joins both Packs into one atomic closure.
          for (const pack of ["first", "second"]) {
            expect(Option.isSome(yield* (yield* LockfileReader).acceptedEntry("pack", pack))).toBe(
              true,
            );
          }
          for (const name of ["alpha", "beta"]) {
            expect(workspace.exists(fileRegistryPackagePath(registry, "rules", name))).toBe(true);
            expect(workspace.readFile("AGENTS.md")).toContain(name);
          }
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("refuses an unsafe shared rule native route before publishing either Pack", () => {
    const { workspace, cleanup } = twoRulePacks();
    cleanups.push(cleanup);
    const external = fs.mkdtempSync(path.join(os.tmpdir(), "axm-foreign-native-"));
    cleanups.push(() => fs.rmSync(external, { recursive: true, force: true }));
    const target = path.join(external, "native");
    fs.writeFileSync(target, "Foreign instructions\r\n");
    fs.symlinkSync(target, path.join(workspace.root, "AGENTS.md"));
    return workspace
      .provide(
        Effect.gen(function* () {
          const before = workspace.snapshot();
          const foreign = fs.readFileSync(target, "utf8");
          const result = yield* applySync().pipe(Effect.result);
          expect(result._tag).toBe("Failure");
          expect(workspace.snapshot()).toEqual(before);
          expect(fs.readFileSync(target, "utf8")).toBe(foreign);
          expect(workspace.exists("agent_extensions")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
