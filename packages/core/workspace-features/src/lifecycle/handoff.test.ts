import { createHash, Hash } from "node:crypto";
import { vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { HandoffSkills } from "./index.js";
import { makeLifecycleFixture } from "./testing.js";

const body = "---\nname: review\ncustom: untouched\n---\n# Review\n";
const notes = "Reference notes\n";

/** The manager's published hash: sorted relative paths, each followed by its bytes. */
const managerHash = (files: Readonly<Record<string, string>>) => {
  const hash = createHash("sha256");
  for (const name of Object.keys(files).sort((left, right) => left.localeCompare(right))) {
    hash.update(name);
    hash.update(files[name] ?? "");
  }
  return hash.digest("hex");
};

const writeSkill = (directory: string, files: Readonly<Record<string, string>>) => {
  fs.mkdirSync(directory, { recursive: true });
  for (const [name, content] of Object.entries(files))
    fs.writeFileSync(path.join(directory, name), content);
};

describe("Skills handoff preparation", () => {
  it.effect.each([
    { managerDigest: false, alias: false },
    { managerDigest: true, alias: false },
    { managerDigest: false, alias: true },
    { managerDigest: true, alias: true },
  ])(
    "a manager digest and second native route add no payload reads (manager digest $managerDigest, alias $alias)",
    ({ managerDigest, alias }) =>
      Effect.gen(function* () {
        const world = yield* Effect.acquireRelease(
          Effect.sync(() =>
            makeLifecycleFixture({ sources: "live", settings: { agents: ["claude-code"] } }),
          ),
          (world) => Effect.sync(() => world.cleanup()),
        );
        const files = { "SKILL.md": body, "notes.md": notes };
        const source = path.join(world.root, "upstream", "review");
        const installed = path.join(world.root, ".agents", "skills", "review");
        writeSkill(source, files);
        writeSkill(installed, files);
        if (alias) {
          const link = path.join(world.root, ".claude", "skills", "review");
          fs.mkdirSync(path.dirname(link), { recursive: true });
          fs.symlinkSync(path.relative(path.dirname(link), installed), link);
        }
        const lockPath = path.join(world.root, "skills-lock.json");
        const lock = JSON.stringify({
          version: 1,
          skills: {
            review: {
              source,
              sourceType: "local",
              ...(managerDigest ? { computedHash: managerHash(files) } : {}),
            },
          },
        });
        fs.writeFileSync(lockPath, lock);
        const payload = path.join(installed, "notes.md");
        const recorder = yield* FileSystemRecorder;
        const prepare = world.provide(
          HandoffSkills.prepare({ lockPath, skills: ["review"], all: false }),
        );
        const candidate = yield* prepare;
        expect(candidate.plan.jobs[0]?.steps.length).toBe(1);
        // The manager and the sealed plan use the same installed bytes.
        expect(recorder.contentReads(payload)).toBe(1);
        recorder.reset();
        fs.writeFileSync(payload, "An independent edit");
        const refused = yield* prepare.pipe(Effect.result);
        expect(refused._tag === "Failure" && refused.failure).toMatchObject({
          detail: expect.stringContaining("installed content differs"),
        });
        expect(recorder.contentReads(payload)).toBe(1);
        expect(fs.readFileSync(lockPath, "utf8")).toBe(lock);
        expect(fs.readFileSync(payload, "utf8")).toBe("An independent edit");
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeFileSystem.layer)),
        ),
      ),
  );

  it.effect("fails with the walk's refusal when the installed copy holds an escaping link", () =>
    Effect.gen(function* () {
      const workspace = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeLifecycleFixture({ sources: "live", settings: { agents: ["claude-code"] } }),
        ),
        (workspace) => Effect.sync(() => workspace.cleanup()),
      );
      const sourceFiles = { "SKILL.md": body, "notes.md": notes };
      const source = path.join(workspace.root, "upstream", "review");
      const canonical = path.join(workspace.root, ".agents", "skills", "review");
      const alias = path.join(workspace.root, ".claude", "skills", "review");
      writeSkill(source, sourceFiles);
      writeSkill(canonical, sourceFiles);
      // A link escaping the canonical copy, which the materialized-tree walk refuses.
      fs.symlinkSync(path.join("..", "..", "..", "upstream"), path.join(canonical, "escape"));
      fs.mkdirSync(path.dirname(alias), { recursive: true });
      fs.symlinkSync(path.relative(path.dirname(alias), canonical), alias);
      const lockPath = path.join(workspace.root, "skills-lock.json");
      fs.writeFileSync(
        lockPath,
        JSON.stringify({
          version: 1,
          skills: {
            review: { source, sourceType: "local", computedHash: managerHash(sourceFiles) },
          },
        }),
      );

      const outcome = yield* workspace
        .provide(HandoffSkills.prepare({ lockPath, skills: ["review"], all: false }))
        .pipe(Effect.result);

      expect(outcome._tag).toBe("Failure");
      if (outcome._tag !== "Failure") return;
      expect(outcome.failure).toMatchObject({
        _tag: "MaterializedTreeInvalid",
        root: fs.realpathSync(canonical),
        reason: "unsafe symlink: escape",
      });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});

it.effect.each([false, true])(
  "hashes each independently admitted Handoff tree once, same physical source: %s",
  (sharedRoot) =>
    Effect.scoped(
      Effect.gen(function* () {
        const world = yield* Effect.acquireRelease(
          Effect.sync(() =>
            makeLifecycleFixture({ sources: "live", settings: { agents: ["claude-code"] } }),
          ),
          (item) => Effect.sync(item.cleanup),
        );
        const source = path.join(world.root, "upstream", "review");
        const installed = path.join(world.root, ".agents", "skills", "review");
        writeSkill(installed, { "SKILL.md": body, "notes.md": notes });
        if (sharedRoot) {
          fs.mkdirSync(path.dirname(source), { recursive: true });
          fs.symlinkSync(installed, source);
        } else writeSkill(source, { "SKILL.md": body, "notes.md": notes });
        const lockPath = path.join(world.root, "skills-lock.json");
        fs.writeFileSync(
          lockPath,
          JSON.stringify({ version: 1, skills: { review: { source, sourceType: "local" } } }),
        );
        const updates = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const framedTrees = () =>
          updates.mock.calls.filter(
            ([bytes]) => Buffer.isBuffer(bytes) && bytes.toString() === "agentxm-materialized-tree",
          ).length;
        const prepare = world.provide(
          HandoffSkills.prepare({ lockPath, skills: ["review"], all: false }),
        );
        const candidate = yield* prepare;
        expect(candidate.plan.jobs[0]?.steps).toHaveLength(1);
        expect(framedTrees()).toBe(sharedRoot ? 1 : 2);
        if (!sharedRoot) {
          fs.writeFileSync(path.join(source, "notes.md"), "upstream changed independently");
          const changed = yield* Effect.flip(prepare);
          expect(changed).toMatchObject({
            detail: expect.stringContaining("installed content differs"),
          });
          expect(framedTrees()).toBe(4);
          expect(fs.readFileSync(path.join(installed, "notes.md"), "utf8")).toBe(notes);
        }
      }),
    ).pipe(Effect.provide(NodeServices.layer)),
);
