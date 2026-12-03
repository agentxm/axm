/**
 * Planning decides from its observation of an accepted Registry Hook's
 * package: a drifted Pack member is still acquired, and preparing another
 * release projects that release's manifest rather than the accepted one.
 */
import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { HookManager } from "@agentxm/workspace-kernel/materialization";
import { SourceHostProviders } from "@agentxm/workspace-kernel/sources";
import { acceptedLockedResolutionRef } from "@agentxm/workspace-kernel/workspace-state";

import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../testing/install-world.js";
import { InstallExtensions } from "./index.js";

const HOOK = "guard";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

const world = (): InstallWorld => {
  const created = makeInstallWorld();
  cleanups.push(created.cleanup);
  return created;
};

/** A workspace that accepted `request` after publishing the Hook (and any Pack). */
const accepted = (installed: InstallWorld, request: ReturnType<typeof installRequest>) =>
  Effect.gen(function* () {
    const applied = yield* installed.workspace.provide(
      applyInstallAcceptingExecutionChanges(request),
    );
    expect(deriveOperationOutcome(applied)).toBe("applied");
    return installed;
  });

describe("Hook install planning of an accepted Registry Hook", () => {
  it.effect("prepares another version over an intact Hook from the fetched package", () =>
    Effect.gen(function* () {
      const installed = world();
      installed.registry.writeHook(HOOK, [{ version: "1.0.0" }]);
      yield* accepted(
        installed,
        installRequest({
          type: "hook",
          subject: { kind: "source", source: `@acme/hooks/${HOOK}` },
        }),
      );
      // The later release binds a different event, so the projected binding
      // shows which release's manifest decode the preparation used.
      installed.registry.writeHook(HOOK, [
        { version: "1.0.0" },
        {
          version: "2.0.0",
          files: {
            "hook.json": JSON.stringify({
              owner: "@acme",
              type: "hook",
              name: HOOK,
              version: "2.0.0",
              description: `The ${HOOK} hook.`,
              implementations: [
                {
                  id: "claude-code",
                  protocol: "claude-code",
                  bindings: [
                    {
                      id: "release",
                      event: "PostToolUse",
                      handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
                    },
                  ],
                },
              ],
            }),
          },
        },
      ]);

      // The Hook preparation of the release, beside the intact 1.0.0 package,
      // projects the fetched release's manifest decode, not the one its
      // observation made of the accepted package.
      const prepared = yield* installed.workspace.provide(
        Effect.scoped(
          Effect.gen(function* () {
            const row = yield* acceptedLockedResolutionRef({ type: "hook", name: HOOK });
            if (Option.isNone(row) || row.value.type !== "hook")
              return yield* Effect.die("The Hook was not accepted");
            const [release] = yield* (yield* SourceHostProviders).find(row.value.source, {
              names: [HOOK],
              type: "hook",
              owner: Option.none(),
              versionRange: Option.some("2.0.0"),
            });
            if (release?.type !== "hook") return yield* Effect.die("The release was not found");
            return yield* (yield* HookManager).prepareProjection([release]);
          }),
        ),
      );
      expect(
        prepared.agentOutcomes.flatMap(
          (outcome) => outcome.hook?.bindings.map(({ id, event }) => ({ id, event })) ?? [],
        ),
      ).toEqual([{ id: "release", event: "PostToolUse" }]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe("Pack install planning of an accepted Registry Hook member", () => {
  it.effect("settles a drifted member's acquisition from one observation", () =>
    Effect.gen(function* () {
      const installed = world();
      installed.registry.writeHook(HOOK, [{ version: "1.0.0" }]);
      installed.registry.writePack("toolkit", [
        { version: "1.0.0", dependencies: { [`@acme/hooks/${HOOK}`]: "^1.0.0" } },
      ]);
      const packRequest = installRequest({
        type: "pack",
        subject: { kind: "source", source: "@acme/packs/toolkit" },
      });
      yield* accepted(installed, packRequest);
      fs.writeFileSync(
        nodePath.join(
          installed.workspace.root,
          fileRegistryPackagePath(installed.registry, "hooks", HOOK),
          "drift.txt",
        ),
        "Local drift.\n",
      );

      const candidate = yield* installed.workspace.provide(InstallExtensions.prepare(packRequest));

      expect(
        candidate.execution.plan.jobs
          .flatMap((job) => job.steps)
          .flatMap((step) => (step.acquisitionRefs ?? []).map((ref) => `${ref.type}:${ref.name}`)),
      ).toEqual([`hook:${HOOK}`]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
