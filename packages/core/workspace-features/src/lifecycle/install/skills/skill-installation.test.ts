import * as fs from "node:fs";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as PlatformError from "effect/PlatformError";

import { deriveOperationOutcome, type OperationResult } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import {
  AcceptedResolutionWriter,
  LockfileWriteError,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  applyInstall,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../../testing/install-world.js";
import { writeLocalSkillPackage } from "../../../testing/local-packages.js";
import { configuredUpdateRequest } from "../../update/test-helpers.js";
import { UpdateExtensions } from "../../update/update-extensions.js";

const NAME = "code-review";
const canonical = `agent_extensions/_local/project/vendor/${NAME}/src`;

/** `axm skills update code-review`: the configured sweep narrowed to one skill. */
const prepareUpdate = () =>
  Effect.gen(function* () {
    const candidate = yield* UpdateExtensions.prepare(
      configuredUpdateRequest({ type: "skill", nameFilters: [NAME] }),
    );
    if (candidate.outcome !== "planned") {
      throw new Error(`Expected a planned update, got ${candidate.outcome}`);
    }
    return candidate;
  });

const artifact = (operationResult: OperationResult) => {
  expect(deriveOperationOutcome(operationResult)).toBe("applied");
  expect(operationResult.units).toHaveLength(1);
  const result = operationResult.units[0]?.artifact;
  if (result === undefined) throw new Error("Missing applied skill artifact");
  return result;
};

describe("skill installation application", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const world = (settings: Readonly<Record<string, unknown>> = {}): InstallWorld => {
    const result = makeInstallWorld({ settings });
    cleanups.push(result.cleanup);
    return result;
  };

  it.effect("realizes one shared target for agents that share a native skills directory", () => {
    const agents = ["antigravity", "amp", "claude-code"];
    const targets = [
      { path: `.agents/skills/${NAME}`, change: "created", agentIds: ["antigravity", "amp"] },
      { path: `.claude/skills/${NAME}`, change: "created", agentIds: ["claude-code"] },
    ];
    const { workspace } = world({ agents });
    const source = writeLocalSkillPackage(workspace.root, { name: NAME });
    workspace.writeFile(`vendor/${NAME}/src/references/review.md`, "Review evidence.\n");
    return workspace
      .provide(
        Effect.gen(function* () {
          const result = artifact(
            yield* applyInstall(installRequest({ subject: { kind: "source", source } })),
          );
          expect(result.agents).toEqual(agents);
          expect(result.targets).toEqual(targets);
          expect(workspace.readFile(`${canonical}/SKILL.md`)).toBe(
            workspace.readFile(`vendor/${NAME}/src/SKILL.md`),
          );
          for (const target of targets) {
            const destination = path.join(workspace.root, target.path);
            expect(fs.lstatSync(destination).isSymbolicLink()).toBe(true);
            expect(fs.realpathSync(destination)).toBe(path.join(workspace.root, canonical));
            expect(workspace.readFile(`${target.path}/references/review.md`)).toBe(
              "Review evidence.\n",
            );
          }
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("preserves marker-free content when symlink creation falls back to a copy", () => {
    const { workspace } = world();
    const source = writeLocalSkillPackage(workspace.root, { name: NAME });
    const copyOnly = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const platform = yield* FileSystem.FileSystem;
        return {
          ...platform,
          symlink: () =>
            Effect.fail(
              PlatformError.systemError({
                _tag: "Unknown",
                module: "FileSystem",
                method: "symlink",
                cause: { code: "ENOTSUP" },
                description: "fixture disables symbolic links",
              }),
            ),
        };
      }),
    ).pipe(Layer.provideMerge(NodeServices.layer));
    return workspace
      .provide(
        Effect.gen(function* () {
          const result = artifact(
            yield* applyInstall(installRequest({ subject: { kind: "source", source } })),
          );
          expect(result.agents).toEqual(["claude-code"]);
          for (const directory of [`.agents/skills/${NAME}`, `.claude/skills/${NAME}`]) {
            expect(fs.lstatSync(path.join(workspace.root, directory)).isSymbolicLink()).toBe(false);
            expect(workspace.readFile(`${directory}/SKILL.md`)).toBe(
              workspace.readFile(`vendor/${NAME}/src/SKILL.md`),
            );
          }
        }),
      )
      .pipe(Effect.provide(copyOnly));
  });

  it.effect(
    "rolls back canonical content, projections and accepted state if recording an update fails",
    () => {
      const { workspace } = world();
      const source = writeLocalSkillPackage(workspace.root, { name: NAME });
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstall(installRequest({ subject: { kind: "source", source } }));
            workspace.writeFile(
              `vendor/${NAME}/src/SKILL.md`,
              `${workspace.readFile(`vendor/${NAME}/src/SKILL.md`)}\nUncommitted policy.\n`,
            );
            const before = workspace.snapshot();
            const candidate = yield* prepareUpdate();
            const writer = yield* AcceptedResolutionWriter;
            let attempted = false;
            const failed = yield* UpdateExtensions.previewOrApply(
              candidate,
              preapprovedPlanExecution,
            )
              .pipe(Effect.map((result) => result.operationResult))
              .pipe(
                Effect.provideService(AcceptedResolutionWriter, {
                  ...writer,
                  setAccepted: () =>
                    Effect.gen(function* () {
                      attempted = true;
                      expect(workspace.readFile(`${canonical}/SKILL.md`)).toContain(
                        "Uncommitted policy.",
                      );
                      return yield* new LockfileWriteError({
                        path: path.join(workspace.root, "axm.lock"),
                        step: "write-temp",
                        cause: "injected accepted-resolution failure",
                      });
                    }),
                }),
              );
            expect(attempted).toBe(true);
            expect(deriveOperationOutcome(failed)).toBe("failed");
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("records the requested Registry range constraint as intent", () => {
    const { workspace, registry } = world();
    registry.writeSkill(NAME, [{ version: "1.2.3", body: "Published review policy." }]);
    return workspace
      .provide(
        Effect.gen(function* () {
          const result = artifact(
            yield* applyInstall(
              installRequest({
                subject: { kind: "source", source: `@acme/skills/${NAME}@^1.0.0` },
              }),
            ),
          );
          expect(result.version).toBe("1.2.3");
          expect(workspace.readFile("axm.json")).toContain(`@acme/skills/${NAME}@^1.0.0`);
          expect(workspace.readFile("axm.lock")).toContain('version = "1.2.3"');
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
