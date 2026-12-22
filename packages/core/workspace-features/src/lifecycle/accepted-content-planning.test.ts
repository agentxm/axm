/**
 * Planning decides from its observation of an accepted Registry Hook's
 * package: a changed Pack member is preserved, and preparing another
 * release projects that release's manifest rather than the accepted one.
 */
import { Hash } from "node:crypto";
import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach, vi } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { HookManager } from "@agentxm/workspace-kernel/materialization";
import { SourceHostProviders } from "@agentxm/workspace-kernel/sources";
import {
  acceptedLockedResolutionRef,
  workspaceQuery,
} from "@agentxm/workspace-kernel/workspace-state";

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
              bindings: {
                release: { event: "native", effects: [], coverage: "matched", onFailure: "host" },
              },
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
            const manager = yield* HookManager;
            const forRef = manager.agentOutputStatusesForRef;
            if (!forRef) return yield* Effect.die("Missing live Hook outcome evaluator");
            const archive = nodePath.join(
              installed.registry.root,
              "extensions",
              "@acme",
              "hooks",
              HOOK,
              "2.0.0.zip",
            );
            const bytes = fs.readFileSync(archive);
            const hashes = yield* Effect.acquireRelease(
              Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
              (spy) => Effect.sync(() => spy.mockRestore()),
            );
            const frames = (payload: Buffer) =>
              hashes.mock.calls.filter((args) => {
                const chunk: unknown = args[0];
                return chunk instanceof Uint8Array && Buffer.from(chunk).equals(payload);
              }).length;
            const prepared = yield* workspaceQuery(
              manager.observedPrepareProjection([release], undefined, (observed) =>
                Effect.gen(function* () {
                  const options =
                    observed.preparedManifests === undefined
                      ? {}
                      : { preparedManifests: observed.preparedManifests };
                  const outcomes = yield* forRef(release, "projected", options);
                  expect(
                    outcomes.flatMap(
                      (outcome) => outcome.hook?.bindings.map(({ event }) => event) ?? [],
                    ),
                  ).toEqual(["PostToolUse"]);
                  return { agentOutputStatuses: observed.agentOutputStatuses, options };
                }),
              ),
            );
            expect(frames(bytes)).toBe(1);
            const changed = Buffer.from(bytes);
            changed[0] = 0;
            fs.writeFileSync(archive, changed);
            const rejected = yield* workspaceQuery(
              forRef(release, "projected", prepared.options),
            ).pipe(Effect.result);
            expect(rejected._tag).toBe("Failure");
            expect(frames(changed)).toBe(1);
            return prepared;
          }),
        ),
      );
      expect(
        prepared.agentOutputStatuses.flatMap(
          (outcome) => outcome.hook?.bindings.map(({ id, event }) => ({ id, event })) ?? [],
        ),
      ).toEqual([{ id: "release", event: "PostToolUse" }]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe("Pack install planning of an accepted Registry Hook member", () => {
  it.effect("preserves the whole Pack when the accepted Hook contains a personal file", () =>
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

      const before = installed.workspace.snapshot();
      const refusal = yield* installed.workspace
        .provide(InstallExtensions.prepare(packRequest))
        .pipe(Effect.flip);
      expect(refusal).toMatchObject({
        category: "conflict",
        detail: expect.stringContaining("Preserve the whole installed directory"),
      });
      expect(installed.workspace.snapshot()).toEqual(before);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
