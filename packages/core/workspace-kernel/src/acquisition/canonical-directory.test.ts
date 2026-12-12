import { selectCanonicalTreeForReuse } from "../workspace-state/index.js";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { createHash } from "node:crypto";
import * as nodeFs from "node:fs";
import { digestAdmittedText } from "../locations/index.js";
import * as os from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as PlatformError from "effect/PlatformError";
import { NativePlatformTest } from "../locations/testing.js";
import {
  createWorkspaceDirectories,
  protectSelectedWorkspaceEntry,
  recordCreatedDirectory,
} from "../settlement/index.js";
import { WorkspaceTransactionScopeLive } from "../settlement/live.js";
import {
  runWorkspaceTransaction,
  WorkspaceBoundaryClaimsTest,
  WorkspaceTransactionScopeTest,
} from "../settlement/testing.js";
import {
  canonicalMaterializationPaths,
  createCanonicalDirectory,
  inspectMaterializedPackage,
  materializeExternalPackage,
  materializeExternalPackageWithTreeIntegrity,
  replaceCanonicalDirectory,
} from "./canonical-directory.js";
import * as Data from "effect/Data";
import {
  computeMaterializedTreeIntegrity,
  type LockEntry,
  type TreeIntegrity,
} from "../workspace-state/index.js";
import { exactVersion, extensionName, handle } from "../workspace-state/testing.js";

class InjectedFailure extends Data.TaggedError("InjectedFailure")<{
  readonly detail: string;
}> {}

const requestedReview = {
  refType: "registry",
  type: "hook",
  hook: { name: extensionName("review") },
  source: {
    type: "registry",
    name: "test",
    owner: Option.some(handle("@acme")),
    location: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
  },
  owner: handle("@acme"),
  name: extensionName("review"),
  version: exactVersion("1.0.0"),
  integrity: Option.some("sha512-archive"),
  packages: [],
  publisherBindingId: "binding-1",
} as const;

/** The accepted Registry row for `@acme/hooks/review` at the given version and tree. */
const acceptedReview = (version: string, treeIntegrity: TreeIntegrity) =>
  Option.some<LockEntry>({
    source: { type: "registry", url: decodeRegistryEndpointSync("https://registry.agentxm.ai") },
    identity: { owner: handle("@acme"), name: extensionName("review") },
    resolved: {
      version: exactVersion(version),
      integrity: "sha512-archive",
      publisherBindingId: "binding-1",
    },
    treeIntegrity,
  });

const reusableIntegrity = (args: Parameters<typeof selectCanonicalTreeForReuse>[0]) =>
  Effect.gen(function* () {
    const inspect = selectCanonicalTreeForReuse(args);
    if (inspect === undefined) return Option.none();
    return Option.map(yield* inspect(), (tree) => tree.treeIntegrity);
  });

describe("package materialization helpers", () => {
  let tempDir: string;
  let workspaceRoot: string;

  beforeEach(() => {
    tempDir = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-package-materialization-"));
    workspaceRoot = nodePath.join(tempDir, "workspace");
    nodeFs.mkdirSync(workspaceRoot, { recursive: true });
  });

  afterEach(() => {
    nodeFs.rmSync(tempDir, { recursive: true, force: true });
  });

  const run = <A, E>(effect: Effect.Effect<A, E, NodeServices.NodeServices>) =>
    effect.pipe(Effect.provide(NodeServices.layer));

  for (const ownership of ["held", "lost", "redirected"] as const) {
    it.effect(`claims the exact staging pair and confirms publication (${ownership})`, () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = yield* fs.realPath(workspaceRoot);
        const namespace = nodePath.join(nodePath.dirname(root), "claims");
        const table = nodePath.join(namespace, "active.json");
        const parent = nodePath.join(root, "entries");
        yield* fs.makeDirectory(parent);
        const canonicalPath = nodePath.join(parent, "review");
        const { stagingPath } = canonicalMaterializationPaths(canonicalPath);
        const renames: string[] = [];
        const result = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: replaceCanonicalDirectory({
            baseDir: root,
            canonicalPath,
            populate: (stage) =>
              Effect.gen(function* () {
                const claims = yield* fs.readFileString(table);
                expect(JSON.parse(claims)).toMatchObject([
                  { targets: [stagingPath, canonicalPath] },
                ]);
                yield* fs.writeFileString(nodePath.join(stage, "body"), "candidate");
                if (ownership === "lost") yield* fs.writeFileString(table, "[]");
                if (ownership === "redirected") {
                  const moved = nodePath.join(root, "elsewhere");
                  yield* fs.rename(parent, moved);
                  nodeFs.symlinkSync(moved, parent, "junction");
                }
              }),
          }),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeLive({
              workspaceDir: nodePath.join(root, ".axm"),
              settingsPath: nodePath.join(root, "axm.json"),
              lockPath: nodePath.join(root, "axm.lock"),
            }).pipe(Layer.provide(WorkspaceBoundaryClaimsTest(namespace))),
          ),
          Effect.provideService(FileSystem.FileSystem, {
            ...fs,
            rename: (from, to) =>
              fs.rename(from, to).pipe(Effect.tap(() => Effect.sync(() => renames.push(to)))),
          }),
          Effect.result,
        );
        // Empty lease registration and a single publication of the pair.
        expect(renames.filter((to) => to === table)).toHaveLength(2);
        if (ownership !== "held") {
          expect(result).toMatchObject({
            _tag: "Failure",
            failure: { _tag: "WorkspaceRestorationIncomplete" },
          });
          expect(yield* fs.readFileString(nodePath.join(stagingPath, "body"))).toBe("candidate");
          expect(yield* fs.exists(canonicalPath)).toBe(false);
        } else {
          expect(result._tag).toBe("Success");
          expect(yield* fs.readFileString(nodePath.join(canonicalPath, "body"))).toBe("candidate");
        }
      }).pipe(Effect.provide(NativePlatformTest)),
    );
  }

  it.effect(
    "staging refuses a competing directory created during parent preparation and preserves its bytes",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const canonicalPath = nodePath.join(workspaceRoot, "package");
        const { stagingPath } = canonicalMaterializationPaths(canonicalPath);
        const competing = nodePath.join(stagingPath, "competing.txt");
        const outcome = yield* replaceCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          prepareParents: fs
            .makeDirectory(stagingPath)
            .pipe(
              Effect.andThen(fs.writeFileString(competing, "another writer")),
              Effect.as(Effect.void),
            ),
          populate: (stage) => fs.writeFileString(nodePath.join(stage, "ours"), "candidate"),
        }).pipe(Effect.result);
        expect(outcome).toMatchObject({
          _tag: "Failure",
          failure: { _tag: "PackageMaterializationFailed", step: "prepare-staging" },
        });
        expect(yield* fs.readFileString(competing)).toBe("another writer");
        expect(yield* fs.exists(nodePath.join(stagingPath, "ours"))).toBe(false);
        expect(yield* fs.exists(canonicalPath)).toBe(false);
      }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "a newly marked replacement parent refuses the child staging claim after a successful mkdir",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = yield* fs.realPath(workspaceRoot);
        const workspaceDir = nodePath.join(root, ".axm");
        const parent = nodePath.join(root, "packages");
        const canonical = nodePath.join(parent, "review");
        const marker = nodePath.join(parent, "axm.json");
        const held = nodePath.join(root, "original");
        let populated = false;
        const createParent = Effect.gen(function* () {
          const made = yield* createWorkspaceDirectories({
            nativeRoot: root,
            workspaceDir,
            target: parent,
            prepare: protectSelectedWorkspaceEntry,
            record: recordCreatedDirectory,
          });
          expect(made.map((directory) => directory.target)).toEqual([parent]);
          yield* fs.rename(parent, held);
          yield* fs.makeDirectory(parent);
          yield* fs.writeFileString(marker, "{}");
        });
        const receipt = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          targets: [],
          transition: replaceCanonicalDirectory({
            baseDir: root,
            canonicalPath: canonical,
            prepareParents: createParent.pipe(Effect.as(Effect.void)),
            populate: () =>
              Effect.sync(() => {
                populated = true;
              }),
          }),
          validate: () => Effect.void,
        }).pipe(
          Effect.result,
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir,
              settingsPath: nodePath.join(root, "axm.json"),
              lockPath: nodePath.join(root, "axm.lock"),
            }),
          ),
        );
        expect(receipt._tag).toBe("Failure");
        expect(populated).toBe(false);
        expect(yield* fs.readFileString(marker)).toBe("{}");
        expect(yield* fs.readDirectory(held)).toEqual([]);
        expect(yield* fs.exists(canonicalMaterializationPaths(canonical).stagingPath)).toBe(false);
      }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "the scaffold primary file supplies its committed digest to an equal render under the same transaction",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = yield* fs.realPath(workspaceRoot);
        const workspaceDir = nodePath.join(root, ".axm");
        const canonical = nodePath.join(root, "new");
        const selected = nodePath.join(canonical, "body");
        const body = "first line\n";
        const transition = Effect.gen(function* () {
          yield* createCanonicalDirectory({
            baseDir: root,
            canonicalPath: canonical,
            subject: "sample",
            requiredFiles: ["body", "other"],
            publicationReadback: { textDigests: ["body"] },
            populate: (staging) =>
              fs
                .writeFileString(nodePath.join(staging, "body"), body)
                .pipe(Effect.andThen(fs.writeFileString(nodePath.join(staging, "other"), body))),
          });
          const ordinary = Effect.succeed("independent");
          const current = yield* fs.readFileString(selected);
          expect(yield* digestAdmittedText(fs, selected, current, ordinary)).toBe(
            createHash("sha256").update(body).digest("hex"),
          );
          expect(yield* digestAdmittedText(fs, selected, "# heading\n" + current, ordinary)).toBe(
            "independent",
          );
          expect(
            yield* digestAdmittedText(fs, nodePath.join(canonical, "other"), current, ordinary),
          ).toBe("independent");
        });
        yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          targets: [],
          transition,
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir,
              settingsPath: nodePath.join(root, "axm.json"),
              lockPath: nodePath.join(root, "axm.lock"),
            }),
          ),
        );
        expect(yield* digestAdmittedText(fs, selected, body, Effect.succeed("retired"))).toBe(
          "retired",
        );
      }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "staged validation and integrity share each requested file and retain the validator's refusal on a malformed tree",
    () =>
      run(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const source = nodePath.join(workspaceRoot, "source");
          const first = nodePath.join(source, "skill.json");
          const second = nodePath.join(source, "src", "SKILL.md");
          yield* fs.makeDirectory(nodePath.dirname(second), { recursive: true });
          yield* fs.writeFileString(first, "{}");
          yield* fs.writeFileString(second, "first");
          const files: string[] = [];
          const observed = {
            ...fs,
            readFile: (file: string) =>
              fs.readFile(file).pipe(Effect.tap(() => Effect.sync(() => files.push(file)))),
          };
          const inspect = (expected: string) =>
            inspectMaterializedPackage(source, {
              validationFiles: ["skill.json", "src/SKILL.md"],
              validate: (_, read) =>
                Effect.gen(function* () {
                  if (read === undefined)
                    return yield* new InjectedFailure({
                      detail: "validation refused malformed source",
                    });
                  expect(read.text(first)).toEqual(Option.some("{}"));
                  expect(read.text(second)).toEqual(Option.some(expected));
                  expect(read.text(nodePath.join(workspaceRoot, "foreign", "SKILL.md"))).toEqual(
                    Option.none(),
                  );
                }),
            }).pipe(Effect.provideService(FileSystem.FileSystem, observed));
          const previous = yield* inspect("first");
          expect(files.sort()).toEqual([first, second].sort());
          files.length = 0;
          yield* fs.writeFileString(second, "other");
          const changed = yield* inspect("other");
          expect(changed).not.toBe(previous);
          expect(files.sort()).toEqual([first, second].sort());
          yield* fs.symlink(
            nodePath.join(workspaceRoot, "elsewhere"),
            nodePath.join(source, "escape"),
          );
          const failure = yield* inspect("other").pipe(Effect.flip);
          expect(failure).toMatchObject({
            _tag: "InjectedFailure",
            detail: "validation refused malformed source",
          });
        }),
      ),
  );

  it.effect("re-acquires an edited tree instead of accepting its drift", () =>
    run(
      Effect.gen(function* () {
        const installedPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "@acme",
          "hooks",
          "review",
        );
        nodeFs.mkdirSync(installedPath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(installedPath, "review.md"), "accepted");
        const accepted = yield* computeMaterializedTreeIntegrity(installedPath);
        nodeFs.writeFileSync(nodePath.join(installedPath, "review.md"), "edited");

        const reuse = yield* reusableIntegrity({
          canonicalPath: installedPath,
          requested: requestedReview,
          accepted: acceptedReview("1.0.0", accepted),
          force: false,
        });

        expect(reuse).toEqual(Option.none());
      }),
    ),
  );

  it.effect("keeps an intact Registry tree only for its exact archive and authority", () =>
    run(
      Effect.gen(function* () {
        const installedPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "@acme",
          "hooks",
          "review",
        );
        nodeFs.mkdirSync(installedPath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(installedPath, "review.md"), "accepted");
        const accepted = yield* computeMaterializedTreeIntegrity(installedPath);

        const args = {
          canonicalPath: installedPath,
          requested: requestedReview,
          accepted: acceptedReview("1.0.0", accepted),
          force: false,
        };
        expect(yield* reusableIntegrity(args)).toEqual(Option.some(accepted));
        for (const requested of [
          { ...requestedReview, version: exactVersion("1.1.0") },
          { ...requestedReview, integrity: Option.some("sha512-different") },
          { ...requestedReview, integrity: Option.none<string>() },
          { ...requestedReview, publisherBindingId: "binding-2" },
          {
            ...requestedReview,
            source: {
              ...requestedReview.source,
              location: decodeRegistryEndpointSync("https://other.example"),
            },
          },
        ]) {
          expect(selectCanonicalTreeForReuse({ ...args, requested })).toBeUndefined();
        }
      }),
    ),
  );

  it.effect.each(["fresh", "replacement", "failed replacement"] as const)(
    "journals and mutates a canonical backup only when swapping an existing package: %s",
    (mode) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = nodeFs.realpathSync(workspaceRoot);
        const canonical = nodePath.join(root, "package");
        const { stagingPath, backupPath } = canonicalMaterializationPaths(canonical);
        let preimages = 0;
        let retirements = 0;
        let removals = 0;
        let restored = 0;
        const counted = FileSystem.make({
          ...fs,
          lstat: (file) =>
            Effect.gen(function* () {
              if (file === backupPath) {
                const span = yield* Effect.option(Effect.currentSpan);
                if (
                  Option.isSome(span) &&
                  span.value.name === "axm.publish.capture-rollback-preimage"
                )
                  preimages++;
              }
              return yield* fs.lstat(file);
            }),
          rename: (from, to) =>
            Effect.suspend(() => {
              if (from === canonical && to === backupPath) retirements++;
              if (from === backupPath && to === canonical) restored++;
              if (mode === "failed replacement" && from === stagingPath && to === canonical)
                return Effect.fail(
                  PlatformError.badArgument({
                    module: "FileSystem",
                    method: "rename",
                    description: "injected swap failure",
                  }),
                );
              return fs.rename(from, to);
            }),
          remove: (file, options) =>
            Effect.suspend(() => {
              if (file === backupPath) removals++;
              return fs.remove(file, options);
            }),
        });
        if (mode !== "fresh") {
          yield* fs.makeDirectory(canonical);
          yield* fs.writeFileString(nodePath.join(canonical, "body"), "original");
        }
        const tx = WorkspaceTransactionScopeTest({
          workspaceDir: nodePath.join(root, ".axm"),
          settingsPath: nodePath.join(root, "axm.json"),
          lockPath: nodePath.join(root, "axm.lock"),
        });
        const result = yield* runWorkspaceTransaction({
          targets: [],
          claimDefaultTargets: false,
          transition: replaceCanonicalDirectory({
            baseDir: root,
            canonicalPath: canonical,
            populate: (stage) =>
              Effect.gen(function* () {
                yield* fs.writeFileString(nodePath.join(stage, "body"), "next");
                if (mode === "fresh") {
                  yield* fs.makeDirectory(backupPath);
                  yield* fs.writeFileString(nodePath.join(backupPath, "unrelated"), "foreign");
                }
              }),
          }),
          validate: () => Effect.void,
        }).pipe(
          Effect.result,
          Effect.provide(tx),
          Effect.provideService(FileSystem.FileSystem, counted),
        );
        expect(result._tag).toBe(mode === "failed replacement" ? "Failure" : "Success");
        expect(preimages).toBe(mode === "fresh" ? 0 : 1);
        expect(retirements).toBe(mode === "fresh" ? 0 : 1);
        expect(restored).toBe(mode === "failed replacement" ? 1 : 0);
        expect(removals).toBe(mode === "replacement" ? 1 : 0);
        expect(yield* fs.readFileString(nodePath.join(canonical, "body"))).toBe(
          mode === "failed replacement" ? "original" : "next",
        );
        if (mode === "fresh")
          expect(yield* fs.readFileString(nodePath.join(backupPath, "unrelated"))).toBe("foreign");
        else expect(yield* fs.exists(backupPath)).toBe(false);
        expect(yield* fs.exists(stagingPath)).toBe(false);
      }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect("keeps the prior complete tree when staged package validation fails", () =>
    run(
      Effect.gen(function* () {
        const canonicalPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "@acme",
          "hooks",
          "review",
        );
        yield* replaceCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          populate: (stagingPath) =>
            Effect.sync(() => {
              nodeFs.mkdirSync(stagingPath, { recursive: true });
              nodeFs.writeFileSync(nodePath.join(stagingPath, "review.md"), "prior");
            }),
        });

        const failure = yield* replaceCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          populate: (stagingPath) =>
            Effect.sync(() => {
              nodeFs.mkdirSync(stagingPath, { recursive: true });
              nodeFs.writeFileSync(nodePath.join(stagingPath, "review.md"), "invalid next");
            }),
          validate: () =>
            Effect.fail(new InjectedFailure({ detail: "injected validation failure" })),
        }).pipe(Effect.flip);

        expect(failure).toMatchObject({
          _tag: "InjectedFailure",
          detail: "injected validation failure",
        });
        expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "review.md"), "utf8")).toBe(
          "prior",
        );
        expect(nodeFs.existsSync(canonicalMaterializationPaths(canonicalPath).stagingPath)).toBe(
          false,
        );
      }),
    ),
  );

  it.effect("recovers a complete prior tree after interruption during replacement", () =>
    run(
      Effect.gen(function* () {
        const canonicalPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "@acme",
          "hooks",
          "review",
        );
        yield* replaceCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          populate: (stagingPath) =>
            Effect.sync(() => {
              nodeFs.mkdirSync(stagingPath, { recursive: true });
              nodeFs.writeFileSync(nodePath.join(stagingPath, "review.md"), "prior");
            }),
        });
        const paths = canonicalMaterializationPaths(canonicalPath);
        nodeFs.renameSync(canonicalPath, paths.backupPath);
        nodeFs.mkdirSync(paths.stagingPath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(paths.stagingPath, "partial.txt"), "partial");

        yield* replaceCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          populate: (stagingPath) =>
            Effect.sync(() => {
              expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "review.md"), "utf8")).toBe(
                "prior",
              );
              nodeFs.mkdirSync(stagingPath, { recursive: true });
              nodeFs.writeFileSync(nodePath.join(stagingPath, "review.md"), "next");
            }),
        });

        expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "review.md"), "utf8")).toBe("next");
        expect(nodeFs.existsSync(paths.stagingPath)).toBe(false);
        expect(nodeFs.existsSync(paths.backupPath)).toBe(false);
      }),
    ),
  );

  it.effect("discards a stale staging tree before the next replacement", () =>
    run(
      Effect.gen(function* () {
        const canonicalPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "@acme",
          "hooks",
          "review",
        );
        const { stagingPath } = canonicalMaterializationPaths(canonicalPath);
        nodeFs.mkdirSync(stagingPath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(stagingPath, "stale.txt"), "stale");

        yield* replaceCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          populate: (freshStagingPath) =>
            Effect.sync(() => {
              expect(nodeFs.existsSync(nodePath.join(freshStagingPath, "stale.txt"))).toBe(false);
              nodeFs.mkdirSync(freshStagingPath, { recursive: true });
              nodeFs.writeFileSync(nodePath.join(freshStagingPath, "review.md"), "fresh");
            }),
        });

        expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "review.md"), "utf8")).toBe(
          "fresh",
        );
        expect(nodeFs.existsSync(nodePath.join(canonicalPath, "stale.txt"))).toBe(false);
      }),
    ),
  );

  it.effect("publishes a create-only package after discarding stale staging", () =>
    run(
      Effect.gen(function* () {
        const canonicalPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "@acme",
          "rules",
          "review",
        );
        const paths = canonicalMaterializationPaths(canonicalPath);
        const unrelatedSibling = `${canonicalPath}.notes`;
        nodeFs.mkdirSync(paths.stagingPath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(paths.stagingPath, "partial.txt"), "partial");
        nodeFs.mkdirSync(unrelatedSibling, { recursive: true });

        yield* createCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          subject: "Rule",
          requiredFiles: ["rule.json", "src/RULE.md"],
          populate: (stagingPath) =>
            Effect.sync(() => {
              expect(nodeFs.existsSync(nodePath.join(stagingPath, "partial.txt"))).toBe(false);
              nodeFs.mkdirSync(nodePath.join(stagingPath, "src"), { recursive: true });
              nodeFs.writeFileSync(nodePath.join(stagingPath, "rule.json"), "{}\n");
              nodeFs.writeFileSync(nodePath.join(stagingPath, "src", "RULE.md"), "complete\n");
            }),
        });

        expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "src", "RULE.md"), "utf8")).toBe(
          "complete\n",
        );
        expect(nodeFs.existsSync(paths.stagingPath)).toBe(false);
        expect(nodeFs.existsSync(paths.backupPath)).toBe(false);
        expect(nodeFs.existsSync(unrelatedSibling)).toBe(true);
      }),
    ),
  );

  it.effect("restores interrupted create state before reporting a collision", () =>
    run(
      Effect.gen(function* () {
        const canonicalPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "@acme",
          "skills",
          "review",
        );
        const paths = canonicalMaterializationPaths(canonicalPath);
        nodeFs.mkdirSync(paths.backupPath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(paths.backupPath, "skill.json"), "prior\n");
        nodeFs.mkdirSync(paths.stagingPath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(paths.stagingPath, "partial.txt"), "partial\n");

        const failure = yield* createCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          subject: "Skill",
          populate: () => Effect.void,
        }).pipe(Effect.flip);

        expect(failure._tag).toBe("CreateDestinationExists");
        expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "skill.json"), "utf8")).toBe(
          "prior\n",
        );
        expect(nodeFs.existsSync(paths.stagingPath)).toBe(false);
        expect(nodeFs.existsSync(paths.backupPath)).toBe(false);
      }),
    ),
  );

  it.effect("keeps create-only destinations absent until required files validate", () =>
    run(
      Effect.gen(function* () {
        const canonicalPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "@acme",
          "hooks",
          "review",
        );
        const paths = canonicalMaterializationPaths(canonicalPath);

        const failure = yield* createCanonicalDirectory({
          baseDir: workspaceRoot,
          canonicalPath,
          subject: "Hook",
          requiredFiles: ["hook.json", "src/index.ts"],
          populate: (stagingPath) =>
            Effect.sync(() => nodeFs.writeFileSync(nodePath.join(stagingPath, "hook.json"), "{}")),
        }).pipe(Effect.flip);

        expect(failure._tag).toBe("StagedPackageInvalid");
        expect(nodeFs.existsSync(canonicalPath)).toBe(false);
        expect(nodeFs.existsSync(paths.stagingPath)).toBe(false);
      }),
    ),
  );

  it.effect("copies an external package into the canonical path", () =>
    run(
      Effect.gen(function* () {
        const sourcePath = nodePath.join(tempDir, "source");
        const canonicalPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "external",
          "hooks",
          "audit",
        );
        nodeFs.mkdirSync(nodePath.join(sourcePath, "src"), { recursive: true });
        nodeFs.writeFileSync(nodePath.join(sourcePath, "src", "hook.sh"), "#!/usr/bin/env bash\n");
        nodeFs.mkdirSync(canonicalPath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(canonicalPath, "stale.txt"), "stale");

        yield* materializeExternalPackage({
          baseDir: workspaceRoot,
          canonicalPath,
          sourceLocation: pathToFileURL(sourcePath).href,
          copyFailureCode: "validation",
          copyFailureDetail: (target) => `failed to copy to ${target}`,
        });

        expect(nodeFs.existsSync(nodePath.join(canonicalPath, "stale.txt"))).toBe(false);
        expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "src", "hook.sh"), "utf8")).toBe(
          "#!/usr/bin/env bash\n",
        );
      }),
    ),
  );

  it.effect(
    "a self-copy validates its current canonical bytes from the single integrity walk",
    () =>
      run(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const body = nodePath.join(workspaceRoot, "selected");
          const reads: string[] = [];
          const port = FileSystem.make({
            ...fs,
            readFile: (file) =>
              fs.readFile(file).pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    reads.push(file);
                  }),
                ),
              ),
          });
          const acquire = materializeExternalPackageWithTreeIntegrity({
            baseDir: tempDir,
            canonicalPath: workspaceRoot,
            sourceLocation: workspaceRoot,
            copyFailureCode: "validation",
            copyFailureDetail: (path) => path,
            validationFiles: ["selected"],
            validate: (_, captured) =>
              captured?.text(body).pipe(Option.contains("valid"))
                ? Effect.void
                : Effect.fail(new InjectedFailure({ detail: "refused changed canonical bytes" })),
          }).pipe(Effect.provideService(FileSystem.FileSystem, port));
          yield* fs.writeFileString(body, "valid");
          yield* acquire;
          expect(reads.splice(0)).toEqual([body]);
          yield* fs.writeFileString(body, "other");
          expect(yield* acquire.pipe(Effect.flip)).toMatchObject({
            detail: "refused changed canonical bytes",
          });
          expect(reads).toEqual([body]);
          expect(yield* fs.readFileString(body)).toBe("other");
        }),
      ),
  );

  it.effect("reuses accepted external canonical content until refresh is forced", () =>
    run(
      Effect.gen(function* () {
        const sourcePath = nodePath.join(tempDir, "source");
        const canonicalPath = nodePath.join(
          workspaceRoot,
          ".axm",
          "extensions",
          "external",
          "skills",
          "review",
        );
        nodeFs.mkdirSync(sourcePath, { recursive: true });
        nodeFs.writeFileSync(nodePath.join(sourcePath, "SKILL.md"), "source");
        yield* materializeExternalPackage({
          baseDir: workspaceRoot,
          canonicalPath,
          sourceLocation: sourcePath,
          copyFailureCode: "validation",
          copyFailureDetail: (target) => `failed to copy to ${target}`,
        });
        nodeFs.writeFileSync(nodePath.join(sourcePath, "SKILL.md"), "changed source");
        const acceptedTree = yield* computeMaterializedTreeIntegrity(canonicalPath);
        const accepted = Option.some<LockEntry>({
          source: { type: "path", path: sourcePath },
          identity: { name: extensionName("review") },
          resolved: { tree: acceptedTree },
          treeIntegrity: acceptedTree,
        });
        const requested = { refType: "local", name: "review" } as const;

        expect(
          yield* reusableIntegrity({ canonicalPath, requested, accepted, force: false }),
        ).toEqual(Option.some(acceptedTree));
        expect(
          yield* reusableIntegrity({ canonicalPath, requested, accepted, force: true }),
        ).toEqual(Option.none());
        expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "SKILL.md"), "utf8")).toBe(
          "source",
        );
      }),
    ),
  );
});

describe("expected tree publication", () => {
  let tempDir: string;
  let workspaceRoot: string;
  let canonicalPath: string;
  let sourcePath: string;

  beforeEach(() => {
    tempDir = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-canonical-expected-tree-"));
    workspaceRoot = nodePath.join(tempDir, "workspace");
    canonicalPath = nodePath.join(workspaceRoot, ".axm", "extensions", "@acme", "hooks", "review");
    sourcePath = nodePath.join(tempDir, "source");
    nodeFs.mkdirSync(sourcePath, { recursive: true });
    nodeFs.writeFileSync(nodePath.join(sourcePath, "review.md"), "next");
  });

  afterEach(() => {
    nodeFs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("refuses a staged tree that differs from the expected tree before publication", () =>
    Effect.gen(function* () {
      nodeFs.mkdirSync(canonicalPath, { recursive: true });
      nodeFs.writeFileSync(nodePath.join(canonicalPath, "review.md"), "prior");
      const expected = yield* computeMaterializedTreeIntegrity(canonicalPath);

      const failure = yield* materializeExternalPackageWithTreeIntegrity({
        baseDir: workspaceRoot,
        canonicalPath,
        sourceLocation: sourcePath,
        copyFailureCode: "validation",
        copyFailureDetail: (target) => `failed to copy to ${target}`,
        expectedTreeIntegrity: {
          integrity: expected,
          mismatch: () => new InjectedFailure({ detail: "prepared tree changed" }),
        },
      }).pipe(Effect.flip);

      expect(failure._tag).toBe("InjectedFailure");
      expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "review.md"), "utf8")).toBe("prior");
      expect(nodeFs.existsSync(canonicalMaterializationPaths(canonicalPath).stagingPath)).toBe(
        false,
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
