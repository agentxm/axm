/**
 * Activation planning judges acquired content where a decision depends on it:
 * a Pack disable verifies a member's tree before retiring it and keeps a
 * member whose code a native entry still runs, and a Hook enable judges its
 * tree again after settlement observed it.
 */
import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { CurrentWorkObserver } from "@agentxm/host-primitives/work-observation";

import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../testing/install-world.js";
import { DisableExtension, EnableExtension } from "./set-activation.js";
import { applyActivationAcceptingExecutionChanges } from "./test-helpers.js";

/** The acquired canonical root of `name`, wherever its source places it. */
const acquiredRoot = (world: InstallWorld, plural: string, name: string): string => {
  const found = fs
    .readdirSync(nodePath.join(world.workspace.root, "agent_extensions"), {
      recursive: true,
      encoding: "utf8",
    })
    .filter((relative) => relative.endsWith(nodePath.join(plural, name)));
  if (found.length !== 1) throw new Error(`Expected one acquired ${plural}/${name}: ${found}`);
  return nodePath.join(world.workspace.root, "agent_extensions", found[0] ?? "");
};

describe("Activation planning observes canonical content only where a decision reads it", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** A workspace with the Registry Pack `reviews` of the Hook `review` installed. */
  const installedPack = () => {
    const created = makeInstallWorld();
    cleanups.push(created.cleanup);
    created.registry.writeHook("review", [{ version: "1.0.0" }]);
    created.registry.writePack("reviews", [
      { version: "1.0.0", dependencies: { "@acme/hooks/review": "^1.0.0" } },
    ]);
    const install = Effect.gen(function* () {
      const installed = yield* applyInstallAcceptingExecutionChanges(
        installRequest({
          type: "pack",
          subject: { kind: "source", source: "test:@acme/packs/reviews" },
        }),
      );
      expect(deriveOperationOutcome(installed)).toBe("applied");
    });
    return { created, install };
  };

  it.effect(
    "prepares a Pack disable that keeps a member whose registrations are gone",
    () => {
      const { created, install } = installedPack();
      return Effect.gen(function* () {
        yield* install;
        const root = acquiredRoot(created, "hooks", "review");
        // Only a foreign MCP entry still runs the member's code, so the
        // member is kept while its withdrawal changes no registration.
        created.workspace.writeFile(".claude/settings.json", "{}\n");
        created.workspace.writeFile(
          ".mcp.json",
          `${JSON.stringify({
            mcpServers: { foreign: { command: "bash", args: [`${root}/src/hook.sh`] } },
          })}\n`,
        );
        const result = yield* DisableExtension.prepare({ type: "pack", name: "reviews" });
        if (result._tag !== "SetActivation") throw new Error("Expected a change");
        expect(result.blocked).toEqual(Option.none());
        expect(result.artifact.targets).toEqual([{ path: "axm.json", change: "updated" }]);
        expect(result.artifact.references).toEqual([
          {
            path: nodePath.relative(created.workspace.root, root),
            state: "retained",
            reason: "canonical content retained",
          },
        ]);
      }).pipe(created.workspace.provide, Effect.provide(NodeServices.layer));
    },
    { timeout: 60_000 },
  );

  it.effect(
    "refuses a Pack disable whose kept member's tree differs from its accepted resolution",
    () => {
      const { created, install } = installedPack();
      return Effect.gen(function* () {
        yield* install;
        fs.writeFileSync(
          nodePath.join(acquiredRoot(created, "hooks", "review"), "src", "edited.txt"),
          "Edited.\n",
        );
        const failure = yield* DisableExtension.prepare({ type: "pack", name: "reviews" }).pipe(
          Effect.flip,
        );
        // The retirement still verifies the tree before anything takes its digest.
        expect(failure).toMatchObject({
          _tag: "OperationRefused",
          cause: {
            detail: expect.stringContaining("Cannot retire unverified acquired content at"),
          },
        });
      }).pipe(created.workspace.provide, Effect.provide(NodeServices.layer));
    },
    { timeout: 60_000 },
  );
});

describe("Activation planning still judges a handed Hook's tree later in the phase", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "refuses a hook enable whose tree changes after settlement observed it",
    () => {
      const created = makeInstallWorld();
      cleanups.push(created.cleanup);
      created.registry.writeHook("review", [{ version: "1.0.0" }]);
      return Effect.gen(function* () {
        const installed = yield* applyInstallAcceptingExecutionChanges(
          installRequest({
            type: "hook",
            subject: { kind: "source", source: "test:@acme/hooks/review" },
          }),
        );
        expect(deriveOperationOutcome(installed)).toBe("applied");
        yield* applyActivationAcceptingExecutionChanges({
          type: "hook",
          name: "review",
          enabled: false,
        });
        const root = acquiredRoot(created, "hooks", "review");
        // A foreign edit lands right after settlement's tree hash completes.
        let edited = false;
        const prepared = yield* EnableExtension.prepare({ type: "hook", name: "review" }).pipe(
          Effect.provideService(CurrentWorkObserver, {
            record: (fact) => {
              if (edited || fact.kind !== "axm.hash.materialized-tree") return;
              edited = true;
              fs.writeFileSync(nodePath.join(root, "src", "edited.txt"), "Edited.\n");
            },
            detailSelected: () => false,
          }),
          Effect.flip,
        );
        expect(edited).toBe(true);
        // The Hook's projected outcomes judge its tree again in this phase and
        // refuse to prepare the change.
        expect(prepared).toMatchObject({ _tag: "ContributorTreeMismatch", packageRoot: root });
      }).pipe(created.workspace.provide, Effect.provide(NodeServices.layer));
    },
    { timeout: 60_000 },
  );
});
