import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { installableExtensionTypes } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { LockfileReader, LockfileSchema } from "@agentxm/workspace-kernel/workspace-state";
import { nativePackages, serveGitPackages } from "./test-helpers.js";
import {
  applyInstallAcceptingExecutionChanges,
  gitPackagePath,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { applyUninstall, uninstallRequest } from "../uninstall/test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/install/retains-all-native-kinds-from-git",
  title: "Every native extension kind retains its Git package at the source address",
  statement:
    "Installing any of the seven native extension kinds from Git shall retain its complete package at the source host, repository, and package path. Reusing a retained snapshot shall respect an explicitly requested Git ref and shall not select components outside the requested path. Distinct native kinds co-located at one package root shall share one accepted snapshot and retained directory in project and user scopes, preserve existing selections when adding another kind, and remove the package only after its final selected consumer is removed.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption", "workspace-intent-fidelity", "trustworthy-distribution"],
  methods: ["example", "decision-table"],
  boundary: "platform",
  boundaryRationale:
    "Real local Git transport, package files, desired state, accepted lock state, and native outputs exercise every extension kind through the lifecycle boundary.",
  derivedFrom: ["extension-discovery/all-manifest-kinds-from-git-and-path"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Native Git package retention", () => {
  it.effect.each([
    { layout: "separate", scope: "project" },
    { layout: "shared", scope: "project" },
    { layout: "shared", scope: "user" },
  ] as const)(
    "retains seven kinds with $layout roots in $scope scope",
    ({ layout, scope }) =>
      Effect.gen(function* () {
        const world = yield* Effect.acquireRelease(
          Effect.sync(() => makeInstallWorld({ scope })),
          (world) => Effect.sync(world.cleanup),
        );
        const { nameFor, write } = nativePackages(layout);
        const remote = yield* serveGitPackages("native", write);
        yield* world.workspace.provide(
          Effect.gen(function* () {
            const retained = (type: string) =>
              path.join(
                world.workspace.workspaceRoot,
                gitPackagePath(remote.url, `vendor/${nameFor(type)}`),
              );
            let sharedInode: number | undefined;
            for (const [index, type] of installableExtensionTypes.entries()) {
              const installed = yield* applyInstallAcceptingExecutionChanges(
                installRequest({
                  type,
                  subject: { kind: "source", source: remote.url },
                  names: [nameFor(type)],
                  all: false,
                }),
              );
              expect(deriveOperationOutcome(installed), JSON.stringify(installed)).toBe("applied");
              expect(fs.readFileSync(path.join(retained(type), "companion.txt"), "utf8")).toBe(
                "Complete native package.\n",
              );
              const stored = Schema.encodeSync(LockfileSchema)(yield* LockfileReader.lockfile);
              expect(stored.package ?? []).toHaveLength(layout === "shared" ? 1 : index + 1);
              if (layout === "shared") {
                const inode = fs.statSync(retained(type)).ino;
                if (sharedInode === undefined) sharedInode = inode;
                expect(inode).toBe(sharedInode);
                expect(fs.readdirSync(retained(type))).toEqual(
                  expect.arrayContaining([
                    "skill.json",
                    "subagent.json",
                    "rule.json",
                    "hook.json",
                    "knowledge.json",
                    "mcp.json",
                    "pack.json",
                  ]),
                );
              }
            }
            for (const [index, type] of installableExtensionTypes.entries()) {
              const removed = yield* applyUninstall(
                uninstallRequest({ type, selector: nameFor(type) }),
              );
              expect(deriveOperationOutcome(removed), JSON.stringify(removed)).toBe("applied");
              expect(fs.existsSync(retained(type))).toBe(
                layout === "shared" && index < installableExtensionTypes.length - 1,
              );
            }
          }),
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    60_000,
  );
});
