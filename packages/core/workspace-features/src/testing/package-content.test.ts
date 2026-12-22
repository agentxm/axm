import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import {
  PackageContentAdapters,
  PackageContentError,
  npmPackageContent,
  type PackageContentAdapter,
} from "@agentxm/workspace-kernel/sources";
import { memoryPackageAdapter } from "@agentxm/workspace-kernel/sources/testing";
import { DiscoverExtensions, DiscoverOutputSchema } from "../discovery/index.js";
import { ExportLock, ListExtensions } from "../inspection/index.js";
import { applyInstall, installRequest, makeInstallWorld, previewInstall } from "./install-world.js";
import { applySync, expectResolved } from "./sync-fixture.js";
import * as Option from "effect/Option";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { UninstallExtensions, UpdateExtensions } from "../lifecycle/index.js";

const recommendation = {
  ref: "@acme/skills/review",
  source: { type: "package", path: "skills/review" },
};
const skill = "---\nname: review\ndescription: Review widget code.\n---\n# Review\n";
const files = {
  "skills/review/SKILL.md": skill,
  "skills/review/assets/info.txt": "Selected data",
  "skills/private/SKILL.md": "---\nname: private\n---\n# For maintainers\n",
  "skills/review/example/extra/SKILL.md": "# Nested example",
};
const library = {
  type: "npm" as const,
  key: "widgets",
  name: "widget-kit",
  version: "3.2.0",
  files,
  agentExtensions: [recommendation],
};
const generic = {
  ...library,
  type: "generic" as const,
  key: "team/widgets/widget-kit",
  version: "r42",
};
const native = ".claude/skills/review/SKILL.md";

const consumer = Effect.gen(function* () {
  const { workspace } = yield* Effect.acquireRelease(
    Effect.sync(() => makeInstallWorld({ installedExecutables: ["claude"] })),
    (world) => Effect.sync(world.cleanup),
  );
  const run = <A, E, R>(
    adapters: ReadonlyArray<PackageContentAdapter>,
    effect: Effect.Effect<A, E, R>,
  ) =>
    Effect.scoped(
      workspace.provide(effect).pipe(Effect.provideService(PackageContentAdapters, adapters)),
    );
  const discover = (adapters: ReadonlyArray<PackageContentAdapter>) =>
    Effect.gen(function* () {
      const result = yield* run(adapters, DiscoverExtensions.query({ projectDir: workspace.root }));
      return yield* Schema.decodeUnknownEffect(DiscoverOutputSchema)(result.document);
    });
  const adopt = Effect.fnUntraced(function* (
    adapters: ReadonlyArray<PackageContentAdapter>,
    expected: string,
  ) {
    const before = workspace.snapshot();
    const observed = yield* discover(adapters);
    expect(observed.candidateCount).toBe(2);
    expect(observed.coverage).toEqual({ local: "complete", community: "not-requested" });
    const entries = observed.items[0]?.extensions;
    expect(entries).toMatchObject([
      { embedded: true, nativeName: "private", recommended: false },
      {
        embedded: true,
        nativeName: "review",
        recommended: true,
        official: false,
        ref: recommendation.ref,
      },
    ]);
    const preview = entries?.[1]?.previews[0];
    expect(preview).toEqual(["axm", "skills", "install", expected, "--preview"]);
    const source = preview?.[3];
    if (!source) throw new Error("Missing preview locator");
    const request = installRequest({ type: "skill", subject: { kind: "source", source } });
    const previewResult = yield* run(adapters, previewInstall(request));
    expect(deriveOperationOutcome(previewResult), JSON.stringify(previewResult)).toBe("previewed");
    expect(workspace.snapshot()).toEqual(before);
    const applied = yield* run(adapters, applyInstall(request));
    expect(deriveOperationOutcome(applied), JSON.stringify(applied)).toBe("applied");
    expect(workspace.readFile(native)).toBe(skill);
    expect(workspace.exists(".claude/skills/private")).toBe(false);
    const retained = Object.fromEntries(
      Object.entries(workspace.snapshot()).filter(([name]) => name.startsWith("agent_extensions")),
    );
    const selected = Object.keys(retained).find((name) =>
      name.endsWith(path.join("review", "SKILL.md")),
    );
    if (!selected) throw new Error("Missing retained Skill");
    const root = path.dirname(selected);
    expect(workspace.readFile(path.join(root, "assets/info.txt"))).toBe(
      files["skills/review/assets/info.txt"],
    );
    expect(workspace.readFile(path.join(root, "example/extra/SKILL.md"))).toBe(
      files["skills/review/example/extra/SKILL.md"],
    );
    const lock = workspace.readFile("axm.lock");
    for (const file of ["axm.json", "axm.lock"]) {
      expect(workspace.readFile(file)).not.toContain("axm-embedded-");
      expect(workspace.readFile(file)).not.toContain(workspace.root);
    }
    return { observed, root, retained, lock };
  });
  return { workspace, run, discover, adopt };
});

describe("Portable package lifecycle", () => {
  it.effect(
    "produces the same recommendations, actions, accepted lock and bytes from npm and a pathless view",
    () =>
      Effect.gen(function* () {
        const installed = yield* consumer;
        const memory = yield* consumer;
        const { name, version, agentExtensions } = library;
        installed.workspace.writeFile(
          "package.json",
          JSON.stringify({ dependencies: { widgets: "npm:widget-kit@^3" } }),
        );
        installed.workspace.writeFile(
          "node_modules/widgets/package.json",
          JSON.stringify({ name, version, agentExtensions }),
        );
        for (const [name, content] of Object.entries(files))
          installed.workspace.writeFile("node_modules/widgets/" + name, content);
        const locator = "package:npm/widgets//skills/review";
        const host = yield* FileSystem.FileSystem;
        const reads: string[] = [];
        const packageRoot = path.join(installed.workspace.root, "node_modules/widgets");
        const observed = yield* installed.discover([npmPackageContent]).pipe(
          Effect.provideService(FileSystem.FileSystem, {
            ...host,
            stream: (file, options) => {
              if (file.startsWith(packageRoot + path.sep))
                reads.push(path.relative(packageRoot, file).split(path.sep).join("/"));
              return host.stream(file, options);
            },
          }),
        );
        expect(reads.sort()).toEqual([
          "package.json",
          "skills/private/SKILL.md",
          "skills/review/SKILL.md",
        ]);
        const npm = yield* installed.adopt([npmPackageContent], locator);
        expect(npm.observed).toEqual(observed);
        const { adapter, stats } = memoryPackageAdapter(library);
        const virtual = yield* memory.adopt([adapter], locator);
        expect(virtual).toEqual(npm);
        const parity = JSON.stringify(
          {
            discovery: virtual.observed,
            retained: Object.fromEntries(
              Object.entries(virtual.retained).map(([name, bytes]) => [
                name.split(path.sep).join("/"),
                bytes,
              ]),
            ),
          },
          null,
          2,
        );
        yield* Effect.promise(() =>
          expect(parity).toMatchFileSnapshot("./__snapshots__/package-parity.txt"),
        );
        yield* Effect.promise(() =>
          expect(virtual.lock).toMatchFileSnapshot("./__snapshots__/package-lock.txt"),
        );
        expect(stats.opened).toBeGreaterThan(1);
        expect(stats.closed).toBe(stats.opened);
        expect(stats.reads.slice(0, 2).sort()).toEqual([
          "skills/private/SKILL.md",
          "skills/review/SKILL.md",
        ]);
        expect(memory.workspace.exists("node_modules")).toBe(false);
        expect(memory.workspace.exists("package.json")).toBe(false);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    30000,
  );

  it.effect(
    "reopens a generic package for exact restoration, rejects drift and updates only by request",
    () =>
      Effect.gen(function* () {
        const { workspace, run, adopt } = yield* consumer;
        const original = memoryPackageAdapter(generic);
        const selected = yield* adopt(
          [npmPackageContent, original.adapter],
          "package:generic/team/widgets/widget-kit//skills/review",
        );
        expect(selected.lock).toContain("pkg:generic/widget-kit@r42");
        expect(original.stats.closed).toBe(original.stats.opened);
        const closed = original.stats.closed;
        const retained = yield* run([], applySync());
        expect(retained._tag).toBe("AlreadyReconciled");
        expect(workspace.readFile(native)).toBe(skill);
        expect(workspace.readFile("axm.lock")).toBe(selected.lock);
        expect((yield* run([], ListExtensions.query({ filter: "all" }))).items).toMatchObject([
          { name: "review", source: { kind: "package" } },
        ]);
        const inventory = yield* run([], ExportLock.query());
        expect(inventory).toContain("pkg:generic/widget-kit@r42");
        expect(inventory).not.toContain("axm-embedded-");
        fs.rmSync(path.join(workspace.root, selected.root), { recursive: true });
        const missing = workspace.snapshot();
        for (const changed of [
          { name: "imposter" },
          { version: "r43" },
          { files: { ...files, "skills/review/SKILL.md": skill + "!" } },
        ]) {
          const other = memoryPackageAdapter({ ...generic, ...changed });
          const refused = yield* run([other.adapter], applySync()).pipe(Effect.result);
          if (Result.isSuccess(refused)) {
            const operation = expectResolved(refused.success);
            expect(["failed", "blocked"], JSON.stringify(operation)).toContain(
              deriveOperationOutcome(operation),
            );
          }
          expect(other.stats.closed).toBe(other.stats.opened);
          expect(workspace.snapshot()).toEqual(missing);
        }
        const reopened = memoryPackageAdapter(generic);
        const restored = expectResolved(yield* run([reopened.adapter], applySync()));
        expect(deriveOperationOutcome(restored), JSON.stringify(restored)).toBe("applied");
        expect(reopened.stats.opened).toBeGreaterThan(0);
        expect(reopened.stats.closed).toBe(reopened.stats.opened);
        expect(workspace.readFile(native)).toBe(skill);
        expect(workspace.readFile("axm.lock")).toBe(selected.lock);
        yield* Effect.promise(() =>
          expect(selected.lock).toMatchFileSnapshot("./__snapshots__/restored-generic-lock.txt"),
        );
        const revision = memoryPackageAdapter({
          ...generic,
          version: "r43",
          agentExtensions: [],
          files: { ...files, "skills/review/SKILL.md": skill + "new" },
        });
        const update = yield* run(
          [revision.adapter],
          Effect.gen(function* () {
            const prepared = yield* UpdateExtensions.prepare({
              kind: "configured",
              selector: { resourceType: "skill", source: Option.none(), nameFilters: ["review"] },
              planName: "Update review",
              planDescription: Option.none(),
              reinstall: false,
            });
            if (prepared.outcome === "nothing-configured")
              throw new Error("Missing configured Skill");
            return (yield* UpdateExtensions.previewOrApply(prepared, preapprovedPlanExecution))
              .operationResult;
          }),
        );
        expect(deriveOperationOutcome(update), JSON.stringify(update)).toBe("applied");
        expect(revision.stats.closed).toBe(revision.stats.opened);
        expect(workspace.readFile(native)).toBe(skill + "new");
        expect(workspace.readFile("axm.lock")).toContain("pkg:generic/widget-kit@r43");
        const removed = yield* run(
          [],
          Effect.gen(function* () {
            const prepared = yield* UninstallExtensions.prepare({
              type: Option.some("skill"),
              selector: "review",
            });
            return yield* UninstallExtensions.previewOrApply(prepared, preapprovedPlanExecution);
          }),
        );
        expect(deriveOperationOutcome(removed), JSON.stringify(removed)).toBe("applied");
        expect(workspace.exists(native)).toBe(false);
        expect(workspace.exists(selected.root)).toBe(false);
        expect(original.stats.opened).toBe(closed);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    30000,
  );

  it.effect(
    "refuses unavailable, truncated and unsafe installations without consulting another source",
    () =>
      Effect.gen(function* () {
        const { workspace, run } = yield* consumer;
        for (const parent of ["", "node_modules/widgets/"])
          workspace.writeFile(parent + "skills/review/SKILL.md", skill);
        const before = workspace.snapshot();
        const other = {
          ...npmPackageContent,
          detect: () => Effect.die("Attempted fallback to npm"),
        };
        const request = installRequest({
          type: "skill",
          subject: { kind: "source", source: "package:generic/widgets//skills/review" },
        });
        const selected = { ...generic, key: "widgets" };
        const unavailable = memoryPackageAdapter({ ...selected, metadataOnly: true });
        const truncated = memoryPackageAdapter({
          ...selected,
          resources: (base) => ({
            ...base,
            list: (name) =>
              Stream.concat(
                base.list(name),
                Stream.fail(
                  new PackageContentError({
                    reason: "incomplete",
                    path: name,
                    detail: "Incomplete listing",
                  }),
                ),
              ),
          }),
        });
        const traversal = memoryPackageAdapter({
          ...selected,
          resources: (base) => ({ ...base, list: () => Stream.succeed("../sibling") }),
        });
        for (const { adapter, stats } of [unavailable, truncated, traversal]) {
          const refused = yield* run([other, adapter], applyInstall(request)).pipe(Effect.result);
          if (Result.isSuccess(refused))
            expect(["blocked", "failed"]).toContain(deriveOperationOutcome(refused.success));
          expect(workspace.snapshot()).toEqual(before);
          expect(stats.closed).toBe(stats.opened);
        }
        expect(truncated.stats.opened).toBeGreaterThan(0);
        expect(traversal.stats.opened).toBeGreaterThan(0);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "distinguishes unavailable and incomplete views from an empty package while keeping unrelated observations",
    () =>
      Effect.gen(function* () {
        const { workspace, discover } = yield* consumer;
        workspace.writeFile(
          "package.json",
          JSON.stringify({ dependencies: { widgets: "npm:widget-kit@^3" } }),
        );
        workspace.writeFile(
          "node_modules/widgets/package.json",
          JSON.stringify({ name: library.name, version: library.version }),
        );
        workspace.writeFile("node_modules/widgets/SKILL.md", "# Library");
        const unavailable = memoryPackageAdapter({ ...generic, metadataOnly: true });
        const missing = yield* discover([unavailable.adapter, npmPackageContent]);
        expect(missing.coverage.local).toBe("incomplete");
        expect(missing.items[0]?.extensions).toMatchObject([
          { recommended: true, resolved: false, reason: "unsupported", previews: [] },
        ]);
        expect(missing.items[1]?.extensions[0]).toMatchObject({ resolved: true, embedded: true });
        const empty = memoryPackageAdapter({ ...generic, files: {}, agentExtensions: [] });
        const result = yield* discover([empty.adapter]);
        expect(result).toMatchObject({ items: [], coverage: { local: "complete" } });
        const partial = memoryPackageAdapter({
          ...generic,
          resources: (base) => ({
            ...base,
            list: (name) =>
              Stream.concat(
                base.list(name),
                Stream.fail(
                  new PackageContentError({
                    reason: "incomplete",
                    path: name,
                    detail: "Truncated listing",
                  }),
                ),
              ),
            read: (name) =>
              name === "skills/review/SKILL.md"
                ? Stream.fail(
                    new PackageContentError({
                      reason: "unreadable",
                      path: name,
                      detail: "Unreadable",
                    }),
                  )
                : base.read(name),
          }),
        });
        const report = yield* discover([partial.adapter]);
        expect(report.coverage.local).toBe("incomplete");
        expect(report.items[0]?.extensions).toMatchObject([
          { nativeName: "private", resolved: true },
          { resolved: false, reason: "unreadable", previews: [] },
        ]);
        expect(partial.stats).toMatchObject({ opened: 1, closed: 1 });
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
