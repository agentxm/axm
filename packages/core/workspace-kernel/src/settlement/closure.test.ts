import { NativePlatformTest } from "../locations/testing.js";
/**
 * Closure settlement on a real temporary filesystem: each semantic closure
 * either commits or restores exactly its own writes, independently of the
 * closures beside it, and a restoration that cannot complete is reported as
 * a typed in-memory fact rather than a later workspace write.
 */

import * as nodeFs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import { protectWorkspacePath } from "./context.js";
import { recordFootprint } from "./footprint-recorder.js";
import { runWorkspaceTransaction } from "./testing.js";
import { injectWriteFaults, WorkspaceTransactionScopeTest } from "./testing.js";
import {
  pendingClosureRestorations,
  rollbackWorkspaceClosure,
  settleWorkspaceClosure,
  withWorkspaceClosure,
} from "./transaction.js";

describe("closure settlement", () => {
  let root: string;
  let workspaceDir: string;
  let settingsPath: string;
  let lockPath: string;
  let canonicalFile: string;
  let projectionPath: string;

  beforeEach(() => {
    root = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-closure-"));
    workspaceDir = nodePath.join(root, ".axm");
    settingsPath = nodePath.join(root, "axm.json");
    lockPath = nodePath.join(root, "axm.lock");
    canonicalFile = nodePath.join(root, "agent_extensions", "acme", "skills", "alpha", "SKILL.md");
    projectionPath = nodePath.join(root, ".claude", "skills", "alpha", "SKILL.md");
    nodeFs.mkdirSync(workspaceDir, { recursive: true });
    nodeFs.mkdirSync(nodePath.dirname(canonicalFile), { recursive: true });
    nodeFs.mkdirSync(nodePath.dirname(projectionPath), { recursive: true });
    nodeFs.writeFileSync(settingsPath, '{"skills":{}}\n');
    nodeFs.writeFileSync(lockPath, "version = 1\n");
    nodeFs.writeFileSync(canonicalFile, "# alpha v1\n");
    nodeFs.writeFileSync(projectionPath, "# projected v1\n");
  });

  afterEach(() => {
    nodeFs.rmSync(root, { recursive: true, force: true });
  });

  const scope = () => WorkspaceTransactionScopeTest({ workspaceDir, settingsPath, lockPath });

  const read = (target: string) => nodeFs.readFileSync(target, "utf8");

  /** Protect then overwrite, the way every workspace writer does. */
  const write = (target: string, content: string) =>
    protectWorkspacePath(target).pipe(
      Effect.andThen(
        Effect.flatMap(FileSystem.FileSystem, (fs) => fs.writeFileString(target, content)),
      ),
      Effect.andThen(recordFootprint({ path: target, change: "modified" })),
    );

  const families = () => [settingsPath, lockPath, canonicalFile, projectionPath];

  it.effect(
    "a closure that fails after writing settings, lock, canonical content, and a projection restores all four byte-for-byte while the earlier settled closure stays committed",
    () =>
      Effect.gen(function* () {
        yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            yield* withWorkspaceClosure("alpha")(
              Effect.forEach(families(), (target) => write(target, `alpha: ${target}\n`)),
            );
            yield* settleWorkspaceClosure("alpha");
            yield* withWorkspaceClosure("beta")(
              Effect.forEach(families(), (target) => write(target, `beta: ${target}\n`)),
            );
            yield* rollbackWorkspaceClosure("beta");
          }),
          validate: () => Effect.void,
        });
        for (const target of families()) {
          expect(read(target)).toBe(`alpha: ${target}\n`);
        }
        expect(nodeFs.existsSync(nodePath.join(workspaceDir, "tmp"))).toBe(false);
      }).pipe(Effect.provide(scope().pipe(Layer.provideMerge(NativePlatformTest)))),
  );

  it.effect(
    "a restoration that cannot complete yields the typed pending fact naming the retained paths and the preserved snapshot directory",
    () =>
      Effect.gen(function* () {
        const pending = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            yield* withWorkspaceClosure("beta")(write(settingsPath, '{"skills":{"beta":1}}\n'));
            yield* rollbackWorkspaceClosure("beta");
            return yield* pendingClosureRestorations;
          }),
          validate: () => Effect.void,
        });
        expect(Option.isSome(pending)).toBe(true);
        if (Option.isNone(pending)) return;
        const snapshotDir = pending.value.snapshotDir;
        expect(pending.value.failures.map((failure) => failure.closureId)).toEqual(["beta"]);
        expect(pending.value.failures[0]?.retained).toEqual(["axm.json"]);
        expect(snapshotDir).toBeDefined();
        // The failed restoration left the target as the failure left it and
        // preserved the pre-change bytes outside the workspace.
        expect(read(settingsPath)).toBe('{"skills":{"beta":1}}\n');
        expect(nodeFs.existsSync(snapshotDir ?? "")).toBe(true);
        expect(read(nodePath.join(snapshotDir ?? "", "0.snap"))).toBe('{"skills":{}}\n');
        if (snapshotDir !== undefined) nodeFs.rmSync(snapshotDir, { recursive: true, force: true });
      }).pipe(
        Effect.provide(
          scope().pipe(
            Layer.provideMerge(
              injectWriteFaults(
                (operation) => operation.kind === "writeFile" && operation.path === settingsPath,
              ),
            ),
            Layer.provideMerge(NativePlatformTest),
          ),
        ),
      ),
  );

  it.effect("a transaction started inside a closure joins it and restores with it", () =>
    Effect.gen(function* () {
      const nested = nodePath.join(root, "nested.txt");
      nodeFs.writeFileSync(nested, "original\n");
      yield* runWorkspaceTransaction({
        claimDefaultTargets: false,
        transition: Effect.gen(function* () {
          yield* withWorkspaceClosure("beta")(
            runWorkspaceTransaction({
              claimDefaultTargets: false,
              targets: [nested],
              transition: Effect.sync(() => nodeFs.writeFileSync(nested, "changed\n")).pipe(
                Effect.andThen(recordFootprint({ path: nested, change: "modified" })),
              ),
              validate: () => Effect.void,
            }),
          );
          yield* rollbackWorkspaceClosure("beta");
        }),
        validate: () => Effect.void,
      });
      expect(read(nested)).toBe("original\n");
    }).pipe(Effect.provide(scope().pipe(Layer.provideMerge(NativePlatformTest)))),
  );
});
