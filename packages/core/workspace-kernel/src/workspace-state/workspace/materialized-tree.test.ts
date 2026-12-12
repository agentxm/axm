import * as Option from "effect/Option";
import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import {
  verifyPackageRemoval,
  computeMaterializedTreeDigests,
  computeMaterializedTreeIntegrity,
  computeMaterializedTreeIntegrityReading,
} from "./materialized-tree.js";
import { computePackageContentHash } from "./package-hash.js";

const layer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer);

it.effect("checks copied file modes at preview and actual directory modes at publication", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const installed = yield* fs.makeTempDirectoryScoped();
    const incoming = yield* fs.makeTempDirectoryScoped();
    for (const root of [installed, incoming]) {
      yield* fs.writeFileString(path.join(root, "notes"), "same");
      yield* fs.chmod(path.join(root, "notes"), 0o600);
    }
    yield* fs.chmod(installed, 0o700);
    yield* fs.chmod(incoming, 0o755);
    const accepted = { treeIntegrity: yield* computeMaterializedTreeIntegrity(installed) };
    yield* verifyPackageRemoval(installed, accepted, { source: incoming });
    const widened = { category: "conflict", reason: expect.stringContaining("widen permissions") };
    expect(
      yield* Effect.flip(verifyPackageRemoval(installed, accepted, { staged: incoming })),
    ).toMatchObject(widened);
    yield* fs.chmod(path.join(incoming, "notes"), 0o644);
    expect(
      yield* Effect.flip(verifyPackageRemoval(installed, accepted, { source: incoming })),
    ).toMatchObject(widened);
  }).pipe(Effect.provide(layer)),
);

describe("computeMaterializedTreeIntegrity", () => {
  it.effect("retains the persisted digest for a mixed package tree", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.makeDirectory(path.join(root, "empty"));
      yield* fs.makeDirectory(path.join(root, "src"));
      yield* fs.writeFileString(path.join(root, "src", "a.txt"), "one\n");
      yield* fs.chmod(path.join(root, "src", "a.txt"), 0o644);
      yield* fs.symlink("src/a.txt", path.join(root, "link.txt"));
      expect(yield* computeMaterializedTreeIntegrity(root)).toBe(
        "sha256-tree-v2:42310023912ae6c902e6d85f3181c2b6d615edd8b018f59e8c9707303be9d903",
      );
    }).pipe(Effect.scoped, Effect.provide(layer)),
  );

  it.effect(
    "a package validator and source hash use the same regular file bytes and refresh a changed tree",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, "agent.md");
        const alias = path.join(root, "alias.md");
        yield* fs.writeFileString(file, "first");
        yield* fs.symlink("agent.md", alias);
        const expected = yield* computePackageContentHash(root);
        const reads: string[] = [];
        const counting = {
          ...fs,
          readFile: (target: string) =>
            Effect.sync(() => reads.push(target)).pipe(Effect.andThen(fs.readFile(target))),
        };
        const capture = computeMaterializedTreeIntegrityReading(root, "package-content").pipe(
          Effect.provideService(FileSystem.FileSystem, counting),
        );
        const initial = yield* capture;
        expect(initial.read.text(file)).toEqual(Option.some("first"));
        expect(initial.read.text(alias)).toEqual(Option.none());
        expect(yield* Option.getOrThrow(Option.fromUndefinedOr(initial.read.contentHash))).toBe(
          expected,
        );
        expect(reads).toEqual([file]);
        yield* fs.writeFileString(file, "second");
        const fresh = yield* capture;
        expect(fresh.read.text(file)).toEqual(Option.some("second"));
        expect(initial.read.text(file)).toEqual(Option.some("first"));
        expect(fresh.integrity).not.toBe(initial.integrity);
        expect(yield* Option.getOrThrow(Option.fromUndefinedOr(fresh.read.contentHash))).not.toBe(
          expected,
        );
        expect(reads).toEqual([file, file]);
      }).pipe(Effect.scoped, Effect.provide(layer)),
  );

  it.effect("is deterministic and changes for edits, additions, and removals", () =>
    Effect.gen(function* () {
      const root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-tree-"));
      nodeFs.mkdirSync(nodePath.join(root, "src"));
      nodeFs.writeFileSync(nodePath.join(root, "src", "a.txt"), "one");
      const first = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      const repeated = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      expect(repeated).toBe(first);
      nodeFs.writeFileSync(nodePath.join(root, "src", "a.txt"), "two");
      const edited = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      expect(edited).not.toBe(first);
      nodeFs.writeFileSync(nodePath.join(root, "src", "b.txt"), "extra");
      const added = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      expect(added).not.toBe(edited);
      nodeFs.rmSync(nodePath.join(root, "src", "a.txt"));
      const removed = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      expect(removed).not.toBe(added);
    }),
  );

  it.effect("includes contained link targets, executable bits, and empty directories", () =>
    Effect.gen(function* () {
      const root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-tree-link-"));
      nodeFs.writeFileSync(nodePath.join(root, "target.txt"), "target");
      nodeFs.symlinkSync("target.txt", nodePath.join(root, "link.txt"));
      const first = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      nodeFs.unlinkSync(nodePath.join(root, "link.txt"));
      nodeFs.symlinkSync("./target.txt", nodePath.join(root, "link.txt"));
      const changedLink = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      expect(changedLink).not.toBe(first);
      nodeFs.chmodSync(nodePath.join(root, "target.txt"), 0o755);
      const executable = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      expect(executable).not.toBe(changedLink);
      nodeFs.mkdirSync(nodePath.join(root, "empty"));
      const directory = yield* computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer));
      expect(directory).not.toBe(executable);
      nodeFs.unlinkSync(nodePath.join(root, "link.txt"));
      nodeFs.symlinkSync("../outside.txt", nodePath.join(root, "link.txt"));
      const result = yield* Effect.result(
        computeMaterializedTreeIntegrity(root).pipe(Effect.provide(layer)),
      );
      expect(result._tag).toBe("Failure");
    }),
  );
});

describe("computeMaterializedTreeDigests", () => {
  it.effect("frames the same digests as the separate tree and package hashes", () =>
    Effect.gen(function* () {
      const root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-tree-digests-"));
      try {
        nodeFs.writeFileSync(nodePath.join(root, "B.txt"), "upper");
        nodeFs.chmodSync(nodePath.join(root, "B.txt"), 0o755);
        nodeFs.writeFileSync(nodePath.join(root, "a.txt"), "lower");
        nodeFs.mkdirSync(nodePath.join(root, "empty"));
        nodeFs.symlinkSync("a.txt", nodePath.join(root, "link"));
        nodeFs.mkdirSync(nodePath.join(root, "nested", "deeper"), { recursive: true });
        nodeFs.writeFileSync(nodePath.join(root, "nested", "deeper", "run.sh"), "#!/bin/sh\n");
        expect(yield* computeMaterializedTreeDigests(root)).toEqual({
          treeIntegrity: yield* computeMaterializedTreeIntegrity(root),
          contentHash: yield* computePackageContentHash(root),
        });
      } finally {
        nodeFs.rmSync(root, { recursive: true, force: true });
      }
    }).pipe(Effect.provide(layer)),
  );
});
