import type * as NodeServices from "@effect/platform-node/NodeServices";
import type { NativeEntryRemoval } from "../../../locations/index.js";
import { NativePlatformTest } from "../../../locations/testing.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Context from "effect/Context";
import * as Ref from "effect/Ref";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "../../../settlement/live.js";
import { WorkspaceFileWriteLocks } from "../../../settlement/index.js";
import { WorkspaceStateTest } from "../../testing.js";
import { WorkspaceLocation } from "../../workspace/location.js";
import { AcceptedResolutionWriter } from "../../workspace/accepted-resolution-writer.js";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import * as Schema from "effect/Schema";
import { TreeIntegritySchema } from "../../workspace/materialized-tree.js";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions/common";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { LOCKFILE_VERSION, LockfileSchema, type Lockfile, type SkillLockEntry } from "./schema.js";
import { parseLockfileToml } from "./toml-values.js";
import { LockfileVersionUnsupported } from "./errors.js";
import { commitLockfileSnapshotUpdateAtPath, writeLockfileAtPath } from "./lockfile.js";

const treeIntegrity = Schema.decodeUnknownSync(TreeIntegritySchema)(
  `sha256-tree-v2:${"0".repeat(64)}`,
);
const localEntry = (pathValue: string, packageName = "review"): SkillLockEntry => ({
  source: { type: "path", path: pathValue },
  identity: {
    owner: decodeHandleSync("@acme"),
    name: decodeExtensionNameSync(packageName),
  },
  resolved: { tree: treeIntegrity },
  treeIntegrity,
});

describe("lockfile", () => {
  let root: string;
  let axmDir: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-lockfile-"));
    axmDir = path.join(root, ".axm");
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  const run = <A, E>(
    effect: Effect.Effect<
      A,
      E,
      NodeServices.NodeServices | NativeEntryRemoval | WorkspaceFileWriteLocks
    >,
  ) =>
    effect.pipe(
      Effect.provide(Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest)),
    );

  it.effect("patches only the caller's base-to-next entries", () =>
    run(
      Effect.gen(function* () {
        const base: Lockfile = {
          lockfileVersion: LOCKFILE_VERSION,
          skills: { review: localEntry("/sources/old") },
        };
        yield* writeLockfileAtPath(path.join(axmDir, "axm.lock"), {
          lockfileVersion: LOCKFILE_VERSION,
          skills: {
            ...base.skills,
            independent: localEntry("/sources/independent", "independent"),
          },
        });
        const next: Lockfile = {
          lockfileVersion: LOCKFILE_VERSION,
          skills: { review: localEntry("/sources/new") },
        };
        const result = yield* commitLockfileSnapshotUpdateAtPath(
          path.join(axmDir, "axm.lock"),
          base,
          next,
        );
        expect(result.skills["review"]).toEqual(localEntry("/sources/new"));
        expect(result.skills["independent"]).toEqual(
          localEntry("/sources/independent", "independent"),
        );
      }),
    ),
  );

  it.effect("refuses a commit reread of an unsupported version without changing the file", () =>
    run(
      Effect.gen(function* () {
        const target = path.join(root, "axm.lock");
        const raw = "version = 2\n";
        const base: Lockfile = { lockfileVersion: LOCKFILE_VERSION, skills: {} };
        fs.writeFileSync(target, raw);

        const failure = yield* Effect.flip(commitLockfileSnapshotUpdateAtPath(target, base, base));
        expect(failure).toBeInstanceOf(LockfileVersionUnsupported);
        expect(fs.readFileSync(target, "utf8")).toBe(raw);
      }),
    ),
  );

  it.effect("shares one file coordinator across independently built workspace graphs", () =>
    run(
      Effect.gen(function* () {
        const locks = yield* WorkspaceFileWriteLocks;
        const calls = yield* Ref.make<ReadonlyArray<string>>([]);
        const observed = WorkspaceFileWriteLocks.of({
          withLock: (target, effect) =>
            Ref.update(calls, (paths) => [...paths, target]).pipe(
              Effect.andThen(locks.withLock(target, effect)),
            ),
        });
        const options = {
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        } as const;
        const first = yield* Layer.build(WorkspaceStateTest(options)).pipe(
          Effect.provideService(WorkspaceFileWriteLocks, observed),
        );
        const second = yield* Layer.build(WorkspaceStateTest(options)).pipe(
          Effect.provideService(WorkspaceFileWriteLocks, observed),
        );
        const firstWriter = Context.get(first, AcceptedResolutionWriter);
        const secondWriter = Context.get(second, AcceptedResolutionWriter);
        yield* Effect.all(
          [
            firstWriter.setAccepted("skill", "first", localEntry("/sources/first", "first")),
            secondWriter.setAccepted("skill", "second", localEntry("/sources/second", "second")),
          ],
          { concurrency: "unbounded" },
        );
        const target = Context.get(first, WorkspaceLocation).lockPath;
        expect((yield* Ref.get(calls)).filter((call) => call === target)).toEqual([target, target]);
        const written = Schema.decodeUnknownSync(LockfileSchema)(
          parseLockfileToml(fs.readFileSync(target, "utf8")).document,
        );
        expect(Object.keys(written.skills).sort()).toEqual(["first", "second"]);
      }).pipe(Effect.scoped),
    ),
  );
});
