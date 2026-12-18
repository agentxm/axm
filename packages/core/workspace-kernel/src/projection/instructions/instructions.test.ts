import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import * as NodeServices from "@effect/platform-node/NodeServices";
import type { NativeEntryRemoval } from "../../locations/index.js";
import { NativePlatformTest, workObservations } from "../../locations/testing.js";
import { CanonicalNativePathLive } from "../../locations/live.js";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import type { NativeWriteAuthority } from "../../agent-adapters/index.js";
import { readContainerReceipts } from "../../locations/index.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { NativeWriteAuthorityLive } from "../live.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as EffectFileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as PlatformError from "effect/PlatformError";
import { afterEach, beforeEach } from "vitest";
import { extensionTypePluralSegments } from "@agentxm/extension-model/unstable/extensions";
import {
  applyInstructionProjection,
  assertInstructionsGitignoreSafe,
  assertInstructionTargetsSafe,
  instructionProjectionEffects,
  instructionProjectionIsCurrent,
  observeInstructionProjection,
  probeSymlinkSupport,
  removeManagedInstructionTargets,
  syncInstructions,
  type ResolvedInstructionsConfig,
} from "./instructions.js";
import { reconcileInstructions } from "../index.js";
import { ManagedOutputRowsTest, WorkspaceReadTest } from "../../workspace-state/testing.js";
import {
  AcceptedResolutionWriter,
  LockfileReader,
  type WorkspaceOperations,
  type ManagedOutputRowChange,
} from "../../workspace-state/index.js";

const gitLocalEnvironmentVariables = [
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_CONFIG",
  "GIT_CONFIG_PARAMETERS",
  "GIT_CONFIG_COUNT",
  "GIT_OBJECT_DIRECTORY",
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_GRAFT_FILE",
  "GIT_INDEX_FILE",
  "GIT_NO_REPLACE_OBJECTS",
  "GIT_REPLACE_REF_BASE",
  "GIT_PREFIX",
  "GIT_INTERNAL_SUPER_PREFIX",
  "GIT_SHALLOW_FILE",
  "GIT_COMMON_DIR",
] as const;

const git = (root: string, args: ReadonlyArray<string>) => {
  const environment = { ...process.env };
  for (const name of gitLocalEnvironmentVariables) delete environment[name];
  return spawnSync("git", args, { cwd: root, encoding: "utf8", env: environment });
};

const isGitIgnored = (root: string, relativePath: string): boolean =>
  git(root, ["check-ignore", "--quiet", "--no-index", relativePath]).status === 0;

const IGNORED: ResolvedInstructionsConfig = { fileName: "AGENTS.md", gitignoreAliases: true };
const TRACKED: ResolvedInstructionsConfig = { fileName: "AGENTS.md", gitignoreAliases: false };

describe("agent instructions", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-instructions-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const run = <A, E>(
    effect: Effect.Effect<
      A,
      E,
      | NodeServices.NodeServices
      | WorkspaceOperations
      | NativeEntryRemoval
      | NativeWriteAuthority
      | AcceptedResolutionWriter
      | LockfileReader
    >,
  ) =>
    effect.pipe(
      Effect.provide(
        Layer.mergeAll(
          NativeWriteAuthorityPermissive,
          NativePlatformTest,
          Layer.provide(CanonicalNativePathLive, NodeServices.layer),
          WorkspaceReadTest({ baseDir: tempDir }),
          ManagedOutputRowsTest(),
        ),
      ),
    );

  /** The recorded `instructions` rows of the test's in-memory lockfile. */
  const rows = Effect.flatMap(AcceptedResolutionWriter, (writer) =>
    writer.managedOutputRows("instructions"),
  );

  /** Commit row edits the way a writer's caller stages them. */
  const stage = (changes: ReadonlyArray<ManagedOutputRowChange>) =>
    Effect.flatMap(AcceptedResolutionWriter, (writer) =>
      writer.withBatch(writer.stageProjections(changes)),
    );

  /** Reconcile inside an accepted-resolution batch, as every writer's caller does. */
  const reconcile = (args: Parameters<typeof reconcileInstructions>[0]) =>
    Effect.flatMap(AcceptedResolutionWriter, (writer) =>
      writer.withBatch(reconcileInstructions(args)),
    );

  const observe = (args: {
    readonly configuredAgents: ReadonlyArray<string>;
    readonly config?: ResolvedInstructionsConfig;
    readonly scope?: "project" | "user";
    readonly symlinkSupported?: boolean;
  }) =>
    Effect.flatMap(rows, (recorded) =>
      observeInstructionProjection({
        workspaceRoot: tempDir,
        scope: args.scope ?? "project",
        configuredAgents: args.configuredAgents,
        config: args.config ?? TRACKED,
        rows: recorded,
        ...(args.symlinkSupported === undefined ? {} : { symlinkSupported: args.symlinkSupported }),
      }),
    );

  const sync = (args: {
    readonly configuredAgents: ReadonlyArray<string>;
    readonly config?: ResolvedInstructionsConfig;
    readonly dryRun?: boolean;
    readonly symlinkSupported?: boolean;
    readonly replaceUnrecorded?: boolean;
  }) =>
    Effect.gen(function* () {
      const result = yield* syncInstructions({
        workspaceRoot: tempDir,
        scope: "project",
        configuredAgents: args.configuredAgents,
        config: args.config ?? TRACKED,
        dryRun: args.dryRun ?? false,
        rows: yield* rows,
        ...(args.symlinkSupported === undefined ? {} : { symlinkSupported: args.symlinkSupported }),
        ...(args.replaceUnrecorded === undefined
          ? {}
          : { replaceUnrecorded: args.replaceUnrecorded }),
      });
      yield* stage(result.rowChanges);
      return result;
    });

  it.effect("preserves pre-existing .axm/tmp contents when probing symlinks", () =>
    run(
      Effect.gen(function* () {
        const tmpDir = path.join(tempDir, ".axm", "tmp");
        fs.mkdirSync(tmpDir, { recursive: true });
        fs.writeFileSync(path.join(tmpDir, "keep.txt"), "keep\n");

        yield* probeSymlinkSupport(tempDir);

        expect(fs.readFileSync(path.join(tmpDir, "keep.txt"), "utf-8")).toBe("keep\n");
      }),
    ),
  );

  it.effect("keeps user-scope instruction discovery at the home root", () =>
    run(
      Effect.gen(function* () {
        const cloudRoot = path.join(tempDir, "Library", "CloudStorage", "provider", "project");
        fs.mkdirSync(cloudRoot, { recursive: true });
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# User\n");
        fs.writeFileSync(path.join(cloudRoot, "AGENTS.md"), "# Cloud project\n");
        fs.symlinkSync("AGENTS.md", path.join(cloudRoot, "GEMINI.md"));

        const { status } = yield* observe({
          configuredAgents: ["codex"],
          scope: "user",
          symlinkSupported: true,
        });

        expect(status.roots).toEqual([tempDir]);
        expect(status.items.map((item) => item.sourceFile)).toEqual([
          path.join(tempDir, "AGENTS.md"),
        ]);
        expect(status.staleTargets).toEqual([]);
      }),
    ),
  );

  it.effect("skips acquired and authored extension roots in project discovery", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Root\n");
        for (const root of ["agent_extensions", ...extensionTypePluralSegments]) {
          const nested = path.join(tempDir, root, "x");
          fs.mkdirSync(nested, { recursive: true });
          fs.writeFileSync(path.join(nested, "AGENTS.md"), `# ${root}\n`);
        }

        const { status } = yield* observe({ configuredAgents: ["claude-code"] });

        expect(status.roots).toEqual([tempDir]);
      }),
    ),
  );

  it.effect("stops instruction discovery at a nested separate working tree", () =>
    run(
      Effect.gen(function* () {
        const worktree = path.join(tempDir, ".claude", "worktrees", "feature");
        fs.mkdirSync(path.join(worktree, "docs"), { recursive: true });
        fs.mkdirSync(path.join(tempDir, "docs"), { recursive: true });
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        fs.writeFileSync(path.join(tempDir, "docs", "AGENTS.md"), "# Docs\n");
        // A registered worktree carries a `.git` file rather than a directory.
        fs.writeFileSync(path.join(worktree, ".git"), "gitdir: /elsewhere/worktrees/feature\n");
        fs.writeFileSync(path.join(worktree, "AGENTS.md"), "# Worktree\n");
        fs.writeFileSync(path.join(worktree, "docs", "AGENTS.md"), "# Worktree docs\n");
        // An alias the foreign tree owns is never swept as this workspace's residue.
        fs.symlinkSync("AGENTS.md", path.join(worktree, "GEMINI.md"));
        // The directory's own listing decides by name, so a dangling `.git`
        // link still marks a separate tree.
        const dangling = path.join(tempDir, "vendored");
        fs.mkdirSync(dangling);
        fs.symlinkSync(path.join(tempDir, "missing"), path.join(dangling, ".git"));
        fs.writeFileSync(path.join(dangling, "AGENTS.md"), "# Vendored\n");

        const { status } = yield* observe({
          configuredAgents: ["claude-code"],
          symlinkSupported: true,
        });

        expect([...status.roots].sort()).toEqual([path.join(tempDir, "docs"), tempDir].sort());
        expect(status.staleTargets).toEqual([]);
      }),
    ),
  );

  it.effect("never rediscovers an agent configuration directory as a propagation root", () =>
    run(
      Effect.gen(function* () {
        fs.mkdirSync(path.join(tempDir, ".git"));
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");

        yield* sync({
          configuredAgents: ["claude-code", "junie"],
          config: IGNORED,
          symlinkSupported: true,
        });
        expect(fs.readlinkSync(path.join(tempDir, ".junie", "AGENTS.md"))).toBe(
          path.join("..", "AGENTS.md"),
        );
        // The alias `.junie/AGENTS.md` now matches the canonical filename; a
        // second observation must not turn `.junie` into a root of its own.
        const second = yield* sync({
          configuredAgents: ["claude-code", "junie"],
          config: IGNORED,
          symlinkSupported: true,
        });

        expect(second.snapshot.status.roots).toEqual([tempDir]);
        expect(second.written).toEqual([]);
        expect(second.removed).toEqual([]);
        expect(fs.existsSync(path.join(tempDir, ".junie", "CLAUDE.md"))).toBe(false);
        expect(fs.readFileSync(path.join(tempDir, ".gitignore"), "utf8")).not.toContain(
          "/.junie/CLAUDE.md",
        );
      }),
    ),
  );

  it.effect("limits managed patterns to exact projection targets under core.ignorecase", () =>
    run(
      Effect.gen(function* () {
        git(tempDir, ["init", "--quiet", "--initial-branch=main"]);
        git(tempDir, ["config", "core.ignorecase", "true"]);
        for (const root of ["", "docs", "docs[old]", "docs "]) {
          const directory = path.join(tempDir, root);
          fs.mkdirSync(directory, { recursive: true });
          fs.writeFileSync(path.join(directory, "AGENTS.md"), `# ${root || "root"}\n`);
        }
        for (const unrelated of ["content/claude.md", "other/CLAUDE.md", "docso/CLAUDE.md"]) {
          const target = path.join(tempDir, unrelated);
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, "# Authored\n");
        }

        const result = yield* sync({
          configuredAgents: ["claude-code", "junie"],
          config: IGNORED,
          symlinkSupported: true,
        });

        // Authored files at alias names outside the plan carry no proof and
        // are neither collisions nor residue.
        expect(result.removed).toEqual([]);
        expect(isGitIgnored(tempDir, "CLAUDE.md")).toBe(true);
        expect(isGitIgnored(tempDir, "docs/.junie/AGENTS.md")).toBe(true);
        expect(isGitIgnored(tempDir, "docs[old]/CLAUDE.md")).toBe(true);
        expect(isGitIgnored(tempDir, "docs /CLAUDE.md")).toBe(true);
        expect(isGitIgnored(tempDir, "content/claude.md")).toBe(false);
        expect(isGitIgnored(tempDir, "other/CLAUDE.md")).toBe(false);
        expect(isGitIgnored(tempDir, "docso/CLAUDE.md")).toBe(false);
      }),
    ),
  );

  it.effect("reconciles exact patterns as roots, agents, and the source filename change", () =>
    run(
      Effect.gen(function* () {
        fs.mkdirSync(path.join(tempDir, ".git"));
        fs.mkdirSync(path.join(tempDir, "docs"));
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Root\n");
        fs.writeFileSync(path.join(tempDir, "docs", "AGENTS.md"), "# Docs\n");

        yield* sync({
          configuredAgents: ["claude-code", "gemini-cli"],
          config: IGNORED,
          symlinkSupported: true,
        });
        expect(fs.readFileSync(path.join(tempDir, ".gitignore"), "utf8")).toContain(
          "/docs/GEMINI.md",
        );

        fs.rmSync(path.join(tempDir, "docs", "AGENTS.md"));
        const narrowed = yield* sync({
          configuredAgents: ["claude-code"],
          config: IGNORED,
          symlinkSupported: true,
        });
        // The removed root's aliases and the removed agent's alias are swept
        // together with their ignore entries.
        expect([...narrowed.removed].sort()).toEqual(
          [
            path.join(tempDir, "GEMINI.md"),
            path.join(tempDir, "docs", "CLAUDE.md"),
            path.join(tempDir, "docs", "GEMINI.md"),
          ].sort(),
        );
        expect(fs.existsSync(path.join(tempDir, "GEMINI.md"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, "docs", "CLAUDE.md"))).toBe(false);
        expect(fs.readFileSync(path.join(tempDir, ".gitignore"), "utf8")).toBe(
          "# axm:instruction-aliases\n/CLAUDE.md\n# /axm:instruction-aliases\n",
        );

        fs.rmSync(path.join(tempDir, "AGENTS.md"));
        fs.rmSync(path.join(tempDir, "CLAUDE.md"));
        fs.writeFileSync(path.join(tempDir, "CLAUDE.md"), "# Canonical Claude source\n");
        yield* sync({
          configuredAgents: ["claude-code", "gemini-cli"],
          config: { fileName: "CLAUDE.md", gitignoreAliases: true },
          symlinkSupported: true,
        });
        const gitignore = fs.readFileSync(path.join(tempDir, ".gitignore"), "utf8");
        expect(gitignore).toContain("/GEMINI.md");
        expect(gitignore).not.toContain("/CLAUDE.md");
        expect(fs.readFileSync(path.join(tempDir, "CLAUDE.md"), "utf8")).toBe(
          "# Canonical Claude source\n",
        );
      }),
    ),
  );

  it.effect("keys managed copies by physical location when the workspace root is an alias", () =>
    run(
      Effect.gen(function* () {
        // The root arrives through a link, as a macOS /var or Windows 8.3 temp
        // path does, while writes address the physical entry beneath it.
        const physicalRoot = fs.realpathSync(tempDir);
        const workspaceRoot = path.join(physicalRoot, "alias");
        const realRoot = path.join(physicalRoot, "real");
        fs.mkdirSync(realRoot);
        fs.symlinkSync(realRoot, workspaceRoot, "dir");
        const sourcePath = path.join(workspaceRoot, "AGENTS.md");
        const targetPath = path.join(realRoot, "CLAUDE.md");
        fs.mkdirSync(path.join(workspaceRoot, ".git"));
        fs.mkdirSync(path.join(workspaceRoot, "docs"));
        fs.writeFileSync(path.join(workspaceRoot, "docs", "AGENTS.md"), "# Docs\n");
        fs.writeFileSync(sourcePath, "# Aliased workspace\n");
        const args = {
          workspaceRoot,
          scope: "project",
          configuredAgents: ["claude-code"],
          config: IGNORED,
          symlinkSupported: false,
        } as const;

        const first = yield* reconcile(args);
        expect(first.written).toContain(targetPath);
        expect(fs.lstatSync(targetPath).isSymbolicLink()).toBe(false);
        expect([...(yield* rows).keys()].sort()).toEqual([
          ".gitignore",
          "CLAUDE.md",
          "docs/CLAUDE.md",
        ]);

        const unchanged = yield* reconcile(args);
        expect(unchanged.written).toEqual([]);

        fs.writeFileSync(sourcePath, "# Refreshed aliased workspace\n");
        const refreshed = yield* reconcile(args);
        expect(refreshed.written).toContain(targetPath);
        expect(fs.readFileSync(targetPath, "utf8")).toBe("# Refreshed aliased workspace\n");

        const removed = yield* removeManagedInstructionTargets({
          snapshot: yield* observeInstructionProjection({ ...args, rows: yield* rows }),
          dryRun: false,
        });
        expect(removed.removed).toEqual([targetPath, path.join(realRoot, "docs", "CLAUDE.md")]);
        yield* stage(removed.rowChanges);
        expect(fs.existsSync(targetPath)).toBe(false);
        expect(fs.existsSync(sourcePath)).toBe(true);

        const repeated = yield* removeManagedInstructionTargets({
          snapshot: yield* observeInstructionProjection({ ...args, rows: yield* rows }),
          dryRun: false,
        });
        expect(repeated.removed).toEqual([]);
      }),
    ),
  );

  it.effect("preserves an AXM-owned managed copy whose body was edited", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        yield* sync({ configuredAgents: ["claude-code"], symlinkSupported: false });
        const targetPath = path.join(tempDir, "CLAUDE.md");
        const managed = fs.readFileSync(targetPath, "utf-8");
        const edited = managed.replace("# Workspace", "# Repository-formatted");
        fs.writeFileSync(targetPath, edited);

        const { status } = yield* observe({
          configuredAgents: ["claude-code"],
          symlinkSupported: false,
        });
        yield* assertInstructionTargetsSafe({ status, replaceUnrecorded: false });
        const result = yield* reconcile({
          workspaceRoot: tempDir,
          scope: "project",
          configuredAgents: ["claude-code"],
          config: TRACKED,
          symlinkSupported: false,
        });

        expect(result.written).toEqual([]);
        expect(fs.readFileSync(targetPath, "utf-8")).toBe(edited);
        expect(result.snapshot.status.items[0]?.ownership).toBe("owned-current");
      }),
    ),
  );

  it.effect("refuses to replace an unowned target through lint-fix reconciliation", () =>
    run(
      Effect.gen(function* () {
        fs.mkdirSync(path.join(tempDir, ".git"));
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        const privateNotes = "# Private Claude notes\n\nNOT IN GIT. Irreplaceable.\n";
        fs.writeFileSync(path.join(tempDir, "CLAUDE.md"), privateNotes);

        const result = yield* Effect.result(
          reconcile({
            workspaceRoot: tempDir,
            scope: "project",
            configuredAgents: ["claude-code", "gemini-cli"],
            config: IGNORED,
            symlinkSupported: true,
          }),
        );

        expect(result._tag).toBe("Failure");
        expect(fs.readFileSync(path.join(tempDir, "CLAUDE.md"), "utf-8")).toBe(privateNotes);
        // The refusal happens before any write: the other alias is not created either.
        expect(fs.existsSync(path.join(tempDir, "GEMINI.md"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, ".gitignore"))).toBe(false);
      }),
    ),
  );

  it.effect("never replaces an unowned alias directory", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        fs.mkdirSync(path.join(tempDir, "CLAUDE.md"));
        fs.writeFileSync(path.join(tempDir, "CLAUDE.md", "keep.txt"), "keep\n");

        const result = yield* Effect.result(
          sync({
            configuredAgents: ["claude-code"],
            symlinkSupported: true,
            replaceUnrecorded: true,
          }),
        );

        // Even explicit replacement intent covers only files, never a directory.
        expect(result._tag).toBe("Failure");
        const { status } = yield* observe({
          configuredAgents: ["claude-code"],
          symlinkSupported: true,
        });
        expect(status.items[0]).toMatchObject({
          health: "drift",
          ownership: "unowned",
          observedForm: "directory",
        });
        expect(fs.readFileSync(path.join(tempDir, "CLAUDE.md", "keep.txt"), "utf-8")).toBe(
          "keep\n",
        );
      }),
    ),
  );

  it.effect("preflights every alias before removing any owned target", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        fs.symlinkSync("AGENTS.md", path.join(tempDir, "CLAUDE.md"));
        fs.writeFileSync(path.join(tempDir, "GEMINI.md"), "# Human content\n");

        const snapshot = yield* observe({ configuredAgents: ["claude-code", "gemini-cli"] });
        const result = yield* Effect.result(
          removeManagedInstructionTargets({ snapshot, dryRun: false }),
        );

        expect(result._tag).toBe("Failure");
        expect(fs.lstatSync(path.join(tempDir, "CLAUDE.md")).isSymbolicLink()).toBe(true);
        expect(fs.readFileSync(path.join(tempDir, "GEMINI.md"), "utf-8")).toBe("# Human content\n");
      }),
    ),
  );

  it.effect("names the same changed paths in previews and applied instruction runs", () =>
    run(
      Effect.gen(function* () {
        fs.mkdirSync(path.join(tempDir, ".git"));
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# First\n");
        yield* sync({
          configuredAgents: ["claude-code", "gemini-cli", "junie"],
          config: IGNORED,
          symlinkSupported: false,
        });

        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Second\n");
        fs.rmSync(path.join(tempDir, "GEMINI.md"));
        const agents = ["claude-code", "gemini-cli"];
        const before = yield* observe({
          configuredAgents: agents,
          config: IGNORED,
          symlinkSupported: false,
        });
        const effects = instructionProjectionEffects(before);
        const expectedWritten = effects
          .filter((effect) => effect.change !== "removed")
          .map((effect) => effect.path)
          .sort();
        const expectedRemoved = effects
          .filter((effect) => effect.change === "removed")
          .map((effect) => effect.path)
          .sort();
        expect(expectedWritten).toEqual(
          expect.arrayContaining([
            path.join(tempDir, "CLAUDE.md"),
            path.join(tempDir, "GEMINI.md"),
            path.join(tempDir, ".gitignore"),
          ]),
        );
        expect(expectedRemoved).toContain(path.join(tempDir, ".junie", "AGENTS.md"));

        const preview = yield* sync({
          configuredAgents: agents,
          config: IGNORED,
          symlinkSupported: false,
          dryRun: true,
        });
        expect([...preview.written].sort()).toEqual(expectedWritten);
        expect([...preview.removed].sort()).toEqual(expectedRemoved);
        const applied = yield* sync({
          configuredAgents: agents,
          config: IGNORED,
          symlinkSupported: false,
        });
        expect([...applied.written].sort()).toEqual(expectedWritten);
        expect([...applied.removed].sort()).toEqual(expectedRemoved);
      }),
    ),
  );

  it.effect("refuses removal when the final deletion check cannot read an instruction copy", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        const args = { configuredAgents: ["claude-code"], symlinkSupported: false };
        yield* sync(args);
        const target = path.join(tempDir, "CLAUDE.md");
        fs.writeFileSync(target, "# Edited by hand\n");
        const snapshot = yield* observe(args);
        const native = yield* EffectFileSystem.FileSystem;
        let classified = false;
        const failure = yield* removeManagedInstructionTargets({ snapshot, dryRun: true }).pipe(
          Effect.provideService(EffectFileSystem.FileSystem, {
            ...native,
            readFileString: (file, encoding) => {
              if (file !== target) return native.readFileString(file, encoding);
              if (classified)
                return Effect.fail(
                  PlatformError.systemError({
                    _tag: "PermissionDenied",
                    module: "FileSystem",
                    method: "readFileString",
                  }),
                );
              classified = true;
              return native.readFileString(file, encoding);
            },
          }),
          Effect.flip,
        );
        expect(failure._tag).toBe("InstructionMaintenanceFailed");
      }),
    ),
  );

  it.effect("retains an edited copy of a missing source on removal", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        yield* sync({ configuredAgents: ["claude-code", "gemini-cli"], symlinkSupported: false });
        fs.rmSync(path.join(tempDir, "AGENTS.md"));
        fs.writeFileSync(path.join(tempDir, "CLAUDE.md"), "# Edited by hand\n");

        const removal = yield* observe({
          configuredAgents: ["claude-code", "gemini-cli"],
          symlinkSupported: false,
        });
        // Only AXM's last write can show a copy is unedited when its source is gone.
        const removed = yield* removeManagedInstructionTargets({
          snapshot: removal,
          dryRun: false,
        });
        expect(removed.removed).toEqual([path.join(tempDir, "GEMINI.md")]);
        expect(removed.retained).toEqual([
          { path: path.join(tempDir, "CLAUDE.md"), reason: "modified" },
        ]);
        expect(fs.readFileSync(path.join(tempDir, "CLAUDE.md"), "utf-8")).toBe(
          "# Edited by hand\n",
        );
      }),
    ),
  );

  it.effect("derives the prior membership's route targets as its own observation would", () =>
    run(
      Effect.gen(function* () {
        fs.mkdirSync(path.join(tempDir, "docs"));
        fs.mkdirSync(path.join(tempDir, "notes"));
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Root\n");
        fs.writeFileSync(path.join(tempDir, "docs", "AGENTS.md"), "# Docs\n");
        fs.writeFileSync(path.join(tempDir, "notes", "AGENTS.md"), "");
        const recorded = yield* rows;
        const prior = { config: TRACKED, symlinkSupported: true, rows: recorded } as const;
        const snapshot = yield* observeInstructionProjection({
          ...prior,
          workspaceRoot: tempDir,
          scope: "project",
          configuredAgents: ["codex", "claude-code", "opencode"],
          priorConfiguredAgents: ["codex", "claude-code"],
        });
        const independent = yield* observeInstructionProjection({
          ...prior,
          workspaceRoot: tempDir,
          scope: "project",
          configuredAgents: ["codex", "claude-code"],
        });
        expect(snapshot.priorRouteTargets).toEqual(
          independent.plan.items.flatMap((item) =>
            item.action === "skip" ? [] : [item.targetPath],
          ),
        );
        expect(snapshot.priorRouteTargets).toEqual([
          path.join(tempDir, "AGENTS.md"),
          path.join(tempDir, "CLAUDE.md"),
          path.join(tempDir, "docs", "AGENTS.md"),
          path.join(tempDir, "docs", "CLAUDE.md"),
          path.join(tempDir, "notes", "AGENTS.md"),
        ]);
      }),
    ),
  );

  it.effect(
    "leaves a hand-made sibling symlink alone unless it resolves to the canonical file",
    () =>
      run(
        Effect.gen(function* () {
          fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
          fs.writeFileSync(path.join(tempDir, "README.md"), "# Readme\n");
          fs.writeFileSync(path.join(tempDir, "CLAUDE.md"), "# Claude notes\n");
          // A user's own link to an unrelated sibling carries no AXM proof.
          fs.symlinkSync("README.md", path.join(tempDir, "CODEBUDDY.md"));
          // ...while a link to the canonical file is indistinguishable from an
          // alias AXM wrote, so it is residue once no agent wants it.
          fs.symlinkSync("CLAUDE.md", path.join(tempDir, "GEMINI.md"));
          fs.symlinkSync("AGENTS.md", path.join(tempDir, "IFLOW.md"));

          const { status } = yield* observe({
            configuredAgents: ["codex"],
            symlinkSupported: true,
          });
          expect(status.staleTargets.map((item) => item.targetFile)).toEqual([
            path.join(tempDir, "IFLOW.md"),
          ]);

          const result = yield* sync({ configuredAgents: ["codex"], symlinkSupported: true });

          expect(result.removed).toEqual([path.join(tempDir, "IFLOW.md")]);
          expect(fs.readlinkSync(path.join(tempDir, "CODEBUDDY.md"))).toBe("README.md");
          expect(fs.readlinkSync(path.join(tempDir, "GEMINI.md"))).toBe("CLAUDE.md");
          expect(fs.readFileSync(path.join(tempDir, "CLAUDE.md"), "utf-8")).toBe(
            "# Claude notes\n",
          );
        }),
      ),
  );

  it.effect("does not enter directory symlinks or nested AXM workspaces", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        // A tree reachable only through a directory symlink.
        const outside = fs.mkdtempSync(path.join(os.tmpdir(), "agent-instructions-outside-"));
        try {
          fs.writeFileSync(path.join(outside, "AGENTS.md"), "# Outside\n");
          fs.symlinkSync("AGENTS.md", path.join(outside, "GEMINI.md"));
          fs.symlinkSync(outside, path.join(tempDir, "linked"));
          // A nested package that is its own AXM workspace.
          const nested = path.join(tempDir, "packages", "child");
          fs.mkdirSync(nested, { recursive: true });
          fs.writeFileSync(path.join(nested, "axm.json"), "{}\n");
          fs.writeFileSync(path.join(nested, "AGENTS.md"), "# Child\n");
          fs.symlinkSync("AGENTS.md", path.join(nested, "GEMINI.md"));

          const result = yield* sync({ configuredAgents: ["claude-code"], symlinkSupported: true });

          expect(result.snapshot.status.roots).toEqual([tempDir]);
          expect(result.snapshot.status.staleTargets).toEqual([]);
          expect(result.removed).toEqual([]);
          expect(fs.readlinkSync(path.join(outside, "GEMINI.md"))).toBe("AGENTS.md");
          expect(fs.readlinkSync(path.join(nested, "GEMINI.md"))).toBe("AGENTS.md");
          expect(fs.existsSync(path.join(outside, "CLAUDE.md"))).toBe(false);
          expect(fs.existsSync(path.join(nested, "CLAUDE.md"))).toBe(false);
        } finally {
          fs.rmSync(outside, { recursive: true, force: true });
        }
      }),
    ),
  );

  it.effect("removes stale copies by their recorded rows alone", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        yield* sync({ configuredAgents: ["claude-code", "gemini-cli"], symlinkSupported: false });
        // A file AXM has no record of writing is not residue, even at an alias
        // name and even when it carries old in-file markers.
        fs.writeFileSync(
          path.join(tempDir, "IFLOW.md"),
          "<!-- axm:file v=1 ext=@acme/skills/demo src=agent_extensions/@acme/skills/demo/src/SKILL.md -->\n\n# Demo\n",
        );

        const { status } = yield* observe({
          configuredAgents: ["claude-code"],
          symlinkSupported: false,
        });
        expect(status.staleTargets).toHaveLength(1);
        expect(status.staleTargets[0]).toMatchObject({
          targetFile: path.join(tempDir, "GEMINI.md"),
          sourceFile: path.join(tempDir, "AGENTS.md"),
          mechanism: "copy",
          health: "stale",
          ownership: "owned-current",
          observedForm: "copy",
        });

        const result = yield* sync({ configuredAgents: ["claude-code"], symlinkSupported: false });

        expect(result.removed).toEqual([path.join(tempDir, "GEMINI.md")]);
        expect(fs.existsSync(path.join(tempDir, "GEMINI.md"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, "IFLOW.md"))).toBe(true);
        expect(fs.readFileSync(path.join(tempDir, "CLAUDE.md"), "utf-8")).toContain("# Workspace");
      }),
    ),
  );

  it.effect("retains a modified stale copy unless modified copies are discarded", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        yield* sync({ configuredAgents: ["claude-code", "gemini-cli"], symlinkSupported: false });
        fs.writeFileSync(path.join(tempDir, "GEMINI.md"), "# Workspace\n\nLocal note\n");

        const kept = yield* sync({ configuredAgents: ["claude-code"], symlinkSupported: false });
        expect(kept.removed).toEqual([]);
        expect(fs.readFileSync(path.join(tempDir, "GEMINI.md"), "utf-8")).toContain("Local note");
        // The row is withdrawn either way, so the retained file is no longer AXM's.
        expect([...(yield* rows).keys()]).toEqual(["CLAUDE.md"]);
      }),
    ),
  );

  it.effect("withdraws a recorded row whose copy is gone", () =>
    run(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "AGENTS.md"), "# Workspace\n");
        yield* sync({ configuredAgents: ["claude-code"], symlinkSupported: false });
        fs.rmSync(path.join(tempDir, "CLAUDE.md"));

        const orphaned = yield* observe({ configuredAgents: [], symlinkSupported: false });
        expect(orphaned.orphanRows).toEqual(["CLAUDE.md"]);
        expect(instructionProjectionIsCurrent(orphaned)).toBe(false);
        expect(instructionProjectionEffects(orphaned)).toEqual([]);

        yield* sync({ configuredAgents: [], symlinkSupported: false });
        expect((yield* rows).size).toBe(0);
      }),
    ),
  );
});

describe("instruction ignore-pattern withdrawal through the live authority", () => {
  it.effect("forgets a replaced pattern in the call that renders its replacement", () =>
    Effect.gen(function* () {
      const files = yield* EffectFileSystem.FileSystem;
      const root = yield* files.realPath(yield* files.makeTempDirectoryScoped());
      const gitignore = path.join(root, ".gitignore");
      yield* files.makeDirectory(path.join(root, ".git"));
      yield* files.writeFileString(path.join(root, "AGENTS.md"), "source\n");
      yield* files.writeFileString(gitignore, "dist/\n");
      const authority = NativeWriteAuthorityLive.pipe(
        Layer.provide(
          Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
        ),
      );
      yield* Effect.gen(function* () {
        const sync = (configuredAgents: ReadonlyArray<string>) =>
          syncInstructions({
            workspaceRoot: root,
            scope: "project",
            config: IGNORED,
            symlinkSupported: true,
            rows: new Map(),
            configuredAgents,
            eligibleAgentIds: configuredAgents,
            dryRun: false,
          });
        const ignoreUnits = Effect.map(
          readContainerReceipts(path.join(root, ".axm")),
          ({ entries }) =>
            entries
              .filter(({ identity }) => identity.physicalPath === gitignore)
              .map(({ kind, unit }) => `${kind}:${unit}`),
        );
        yield* sync(["claude-code", "junie"]);
        expect(yield* ignoreUnits).toEqual([
          'inserted-key:["instruction-ignore-pattern","/.junie/AGENTS.md"]',
          'inserted-key:["instruction-ignore-pattern","/CLAUDE.md"]',
        ]);
        yield* sync(["claude-code", "gemini-cli"]);
        const ignored = yield* files.readFileString(gitignore);
        expect(ignored).toContain("/GEMINI.md");
        expect(ignored).not.toContain("/.junie/AGENTS.md");
        expect(yield* ignoreUnits).toEqual([
          'inserted-key:["instruction-ignore-pattern","/CLAUDE.md"]',
        ]);
      }).pipe(Effect.provide(authority));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});

/** Admission boundaries of instruction sources and targets, observed through a recording filesystem. */
describe("instruction projection admission boundaries", () => {
  const NO_ROWS = new Map();

  /** A real workspace whose canonical source is `AGENTS.md`, observed through a recording filesystem. */
  const workspace = (files: {
    readonly git?: boolean;
    readonly links?: Readonly<Record<string, string>>;
  }) =>
    Effect.gen(function* () {
      const host = yield* EffectFileSystem.FileSystem;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      if (files.git === true) yield* host.makeDirectory(path.join(root, ".git"));
      yield* host.writeFileString(path.join(root, "AGENTS.md"), "# Workspace\n");
      for (const [link, target] of Object.entries(files.links ?? {}))
        yield* host.symlink(target, path.join(root, link));
      return { root, source: path.join(root, "AGENTS.md") };
    });

  const observeAt = (
    root: string,
    args: {
      readonly configuredAgents: ReadonlyArray<string>;
      readonly config?: ResolvedInstructionsConfig;
      readonly symlinkSupported: boolean;
    },
  ) =>
    observeInstructionProjection({
      workspaceRoot: root,
      scope: "project",
      configuredAgents: args.configuredAgents,
      config: args.config ?? TRACKED,
      symlinkSupported: args.symlinkSupported,
      rows: NO_ROWS,
    });

  const recordedOver =
    (host: Layer.Layer<EffectFileSystem.FileSystem>) =>
    <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      effect.pipe(
        Effect.provide(layerRecordingFileSystem(host)),
        Effect.scoped,
        Effect.provide(
          Layer.mergeAll(
            NativeWriteAuthorityPermissive,
            NativePlatformTest,
            Layer.provide(CanonicalNativePathLive, NodeServices.layer),
          ),
        ),
      );

  const recorded = recordedOver(NodeServices.layer);

  /** The host filesystem on a platform whose directory listings report no entry types. */
  const UntypedListings = Layer.effect(
    EffectFileSystem.FileSystem,
    Effect.gen(function* () {
      const host = yield* EffectFileSystem.FileSystem;
      const untyped: EffectFileSystem.FileSystem = {
        ...host,
        readDirectoryEntries: (target) =>
          host.readDirectoryEntries(target).pipe(
            Effect.map((entries) =>
              entries.map(({ name }): EffectFileSystem.DirectoryEntry => ({
                name,
                type: "Unknown",
              })),
            ),
          ),
      };
      return untyped;
    }),
  ).pipe(Layer.provide(NodeServices.layer));

  /**
   * The host filesystem whose listings report each named directory as a link,
   * as Windows listings do for a directory that is a reparse point.
   */
  const ReparsePointListings = (directories: ReadonlySet<string>) =>
    Layer.effect(
      EffectFileSystem.FileSystem,
      Effect.gen(function* () {
        const host = yield* EffectFileSystem.FileSystem;
        const reparsed: EffectFileSystem.FileSystem = {
          ...host,
          readDirectoryEntries: (target) =>
            host
              .readDirectoryEntries(target)
              .pipe(
                Effect.map((entries) =>
                  entries.map((entry): EffectFileSystem.DirectoryEntry =>
                    directories.has(path.join(target, entry.name))
                      ? { name: entry.name, type: "SymbolicLink" }
                      : entry,
                  ),
                ),
              ),
        };
        return reparsed;
      }),
    ).pipe(Layer.provide(NodeServices.layer));

  it.effect("reports a hard-linked source missing for every planned item without reading it", () =>
    recorded(
      Effect.gen(function* () {
        const host = yield* EffectFileSystem.FileSystem;
        const recording = yield* FileSystemRecorder;
        const ws = yield* workspace({});
        const outside = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        fs.linkSync(ws.source, path.join(outside, "AGENTS.md"));
        recording.reset();
        const snapshot = yield* observeAt(ws.root, {
          configuredAgents: ["claude-code", "gemini-cli"],
          symlinkSupported: true,
        });
        expect(snapshot.status.items.map((item) => [item.agentId, item.health])).toEqual([
          ["claude-code", "missing-source"],
          ["gemini-cli", "missing-source"],
        ]);
        expect(snapshot.status.missingSources).toEqual([ws.source]);
        expect(recording.contentReads(ws.source)).toBe(0);
      }),
    ),
  );

  it.effect(
    "admits the source of the first missing alias once and publishes those exact bytes",
    () =>
      recorded(
        Effect.gen(function* () {
          const ws = yield* workspace({});
          const recorder = yield* FileSystemRecorder;
          const snapshot = yield* observeAt(ws.root, {
            configuredAgents: ["claude-code"],
            symlinkSupported: false,
          });
          recorder.reset();
          const applied = yield* applyInstructionProjection({
            workspaceRoot: ws.root,
            config: TRACKED,
            snapshot,
            dryRun: false,
          });
          const alias = path.join(ws.root, "CLAUDE.md");
          expect(applied.written).toContain(alias);
          expect(recorder.contentReads(ws.source)).toBe(1);
          expect(fs.readFileSync(alias, "utf8")).toBe("# Workspace\n");
        }),
      ),
  );

  it.effect("refuses a source edited after observation before publishing anything", () =>
    recorded(
      Effect.gen(function* () {
        const ws = yield* workspace({});
        const snapshot = yield* observeAt(ws.root, {
          configuredAgents: ["claude-code"],
          symlinkSupported: false,
        });
        fs.writeFileSync(ws.source, "# Edited\n");
        const result = yield* Effect.result(
          applyInstructionProjection({
            workspaceRoot: ws.root,
            config: TRACKED,
            snapshot,
            dryRun: false,
          }),
        );
        expect(result._tag).toBe("Failure");
        expect(fs.existsSync(path.join(ws.root, "CLAUDE.md"))).toBe(false);
      }),
    ),
  );

  it.effect("never publishes verified bytes of a source outside the workspace root", () =>
    recorded(
      Effect.gen(function* () {
        const host = yield* EffectFileSystem.FileSystem;
        const home = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const configRoot = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const external = path.join(configRoot, "AGENTS.md");
        yield* host.writeFileString(external, "# User\n");
        yield* host.symlink(external, path.join(home, "AGENTS.md"));
        const snapshot = yield* observeInstructionProjection({
          workspaceRoot: home,
          scope: "user",
          nativeDirectoryInputs: {
            skillsDirectoryOverrides: {},
            userConfigRootOverrides: { "claude-code": configRoot },
          },
          configuredAgents: ["claude-code"],
          config: TRACKED,
          symlinkSupported: false,
          rows: NO_ROWS,
        });
        const target = path.join(configRoot, "CLAUDE.md");
        expect(snapshot.status.items.map((item) => [item.targetFile, item.health])).toEqual([
          [target, "missing-target"],
        ]);
        const result = yield* Effect.result(
          applyInstructionProjection({
            workspaceRoot: home,
            config: TRACKED,
            snapshot,
            dryRun: false,
          }),
        );
        expect(result._tag).toBe("Failure");
        expect(fs.existsSync(target)).toBe(false);
      }),
    ),
  );

  /** A .gitignore whose write would land outside the workspace, arranged in `root`. */
  const escapingGitignores = [
    [
      "a dangling link",
      (root: string, outside: string) =>
        fs.symlinkSync(path.join(outside, "missing"), path.join(root, ".gitignore")),
    ],
    [
      "a hard link",
      (root: string, outside: string) => {
        fs.writeFileSync(path.join(root, ".gitignore"), "dist/\n");
        fs.linkSync(path.join(root, ".gitignore"), path.join(outside, "ignore"));
      },
    ],
  ] as const;

  for (const [name, arrange] of escapingGitignores)
    it.effect(`refuses applying aliases over a .gitignore with ${name}`, () =>
      recorded(
        Effect.gen(function* () {
          const host = yield* EffectFileSystem.FileSystem;
          const ws = yield* workspace({ git: true });
          const outside = yield* host.realPath(yield* host.makeTempDirectoryScoped());
          arrange(ws.root, outside);
          const foreign = () =>
            fs
              .readdirSync(outside)
              .map((entry) => [entry, fs.readFileSync(path.join(outside, entry), "utf8")]);
          const before = foreign();
          const snapshot = yield* observeAt(ws.root, {
            configuredAgents: ["claude-code"],
            config: IGNORED,
            symlinkSupported: true,
          });
          const live = yield* Effect.flip(assertInstructionsGitignoreSafe(ws.root));
          const refusal = yield* Effect.flip(
            applyInstructionProjection({
              workspaceRoot: ws.root,
              config: IGNORED,
              snapshot,
              dryRun: false,
            }),
          );
          expect(refusal).toEqual(live);
          expect(yield* host.exists(path.join(ws.root, "CLAUDE.md"))).toBe(false);
          expect(foreign()).toEqual(before);
        }),
      ),
    );

  it.effect("classifies each link alias by its own referent and a new link before writing", () =>
    recorded(
      Effect.gen(function* () {
        const ws = yield* workspace({
          links: { "CLAUDE.md": "AGENTS.md", "GEMINI.md": "other.md" },
        });
        fs.writeFileSync(path.join(ws.root, "other.md"), "# Workspace\n");
        const mixed = yield* observeAt(ws.root, {
          configuredAgents: ["claude-code", "gemini-cli"],
          symlinkSupported: true,
        });
        expect(
          mixed.status.items.map((item) => [item.agentId, item.ownership, item.observedForm]),
        ).toEqual([
          ["claude-code", "owned-current", "symlink"],
          ["gemini-cli", "unowned", "symlink"],
        ]);
        // A link created after observation is classified live before anything is written.
        const gemini = path.join(ws.root, "GEMINI.md");
        fs.rmSync(gemini);
        const planned = yield* observeAt(ws.root, {
          configuredAgents: ["claude-code", "gemini-cli"],
          symlinkSupported: true,
        });
        expect(planned.status.items.map((item) => item.ownership)).toEqual([
          "owned-current",
          "absent",
        ]);
        fs.symlinkSync("other.md", gemini);
        const result = yield* Effect.result(
          applyInstructionProjection({
            workspaceRoot: ws.root,
            config: TRACKED,
            snapshot: planned,
            dryRun: false,
          }),
        );
        expect(result._tag).toBe("Failure");
        expect(fs.readlinkSync(gemini)).toBe("other.md");
      }),
    ),
  );

  it.effect("classifies a hard-linked target as unowned without reading it", () =>
    recorded(
      Effect.gen(function* () {
        const host = yield* EffectFileSystem.FileSystem;
        const recording = yield* FileSystemRecorder;
        const ws = yield* workspace({});
        const outside = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const target = path.join(ws.root, "CLAUDE.md");
        yield* host.writeFileString(path.join(outside, "CLAUDE.md"), "# Foreign\n");
        // A hard link is an ordinary file whose content admission is refused.
        fs.linkSync(path.join(outside, "CLAUDE.md"), target);
        recording.reset();
        const snapshot = yield* observeAt(ws.root, {
          configuredAgents: ["claude-code"],
          symlinkSupported: true,
        });
        expect(
          snapshot.status.items.map((item) => [item.agentId, item.ownership, item.observedForm]),
        ).toEqual([["claude-code", "unowned", "file"]]);
        // The refused admission reads nothing foreign.
        expect(recording.contentReads(target)).toBe(0);
      }),
    ),
  );

  it.effect("counts each discovery walk as one unit of its directory listings", () => {
    const work = workObservations(false);
    return recorded(
      Effect.gen(function* () {
        const host = yield* EffectFileSystem.FileSystem;
        const recording = yield* FileSystemRecorder;
        const ws = yield* workspace({});
        yield* host.makeDirectory(path.join(ws.root, "docs"));
        yield* host.writeFileString(path.join(ws.root, "docs", "AGENTS.md"), "# Docs\n");
        recording.reset();
        yield* observeAt(ws.root, {
          configuredAgents: ["claude-code"],
          symlinkSupported: true,
        }).pipe(work.provide);
        const walks = work.facts.filter((fact) => fact.kind === "axm.observation.instruction-tree");
        expect(walks.map((fact) => [fact.outcome, fact.attributes["axm.work.count"]])).toEqual([
          ["success", recording.calls({ method: "readDirectoryEntries" }).length],
        ]);
      }),
    );
  });

  it.effect("discovers the same tree when listings report no entry types", () =>
    Effect.gen(function* () {
      const host = yield* EffectFileSystem.FileSystem;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const outside = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const at = (...segments: ReadonlyArray<string>) => path.join(root, ...segments);
      yield* host.makeDirectory(at(".git"));
      yield* host.writeFileString(at("AGENTS.md"), "# Workspace\n");
      yield* host.writeFileString(at("notes.txt"), "notes\n");
      yield* host.makeDirectory(at("docs"));
      yield* host.writeFileString(at("docs", "AGENTS.md"), "# Docs\n");
      yield* host.symlink("AGENTS.md", at("docs", "GEMINI.md"));
      yield* host.makeDirectory(at(".junie"));
      yield* host.symlink(path.join("..", "AGENTS.md"), at(".junie", "AGENTS.md"));
      yield* host.writeFileString(path.join(outside, "AGENTS.md"), "# Outside\n");
      yield* host.symlink(outside, at("linked"));
      yield* host.makeDirectory(at("checkout"));
      yield* host.writeFileString(at("checkout", ".git"), "gitdir: elsewhere\n");
      yield* host.writeFileString(at("checkout", "AGENTS.md"), "# Foreign\n");
      const observed = Effect.gen(function* () {
        const recording = yield* FileSystemRecorder;
        recording.reset();
        const snapshot = yield* observeAt(root, {
          configuredAgents: ["claude-code"],
          symlinkSupported: true,
        });
        return { snapshot, recording };
      });

      const typed = yield* recorded(observed);
      const untyped = yield* recordedOver(UntypedListings)(observed);

      expect([...typed.snapshot.status.roots].sort()).toEqual([at("docs"), root].sort());
      expect(typed.snapshot.status.staleTargets).not.toEqual([]);
      expect(untyped.snapshot.status).toEqual(typed.snapshot.status);
      expect(untyped.snapshot.plan).toEqual(typed.snapshot.plan);
      // A typed link already costs one `lstat`; every other entry the walk
      // examines costs one more `lstat` untyped and nothing else.
      const lstats = (recording: typeof typed.recording, target: string) =>
        recording.calls({ path: target, method: "lstat" }).length;
      const links = ["linked", path.join("docs", "GEMINI.md")].map((entry) => at(entry));
      const examined = [
        "AGENTS.md",
        "notes.txt",
        "docs",
        ".junie",
        "checkout",
        path.join("docs", "AGENTS.md"),
      ].map((entry) => at(entry));
      for (const entry of [...examined, ...links])
        expect([entry, lstats(untyped.recording, entry) - lstats(typed.recording, entry)]).toEqual([
          entry,
          links.includes(entry) ? 0 : 1,
        ]);
      expect(
        untyped.recording.calls({ method: "lstat" }).length -
          typed.recording.calls({ method: "lstat" }).length,
      ).toBe(examined.length);
      // Children are examined concurrently, so listings are compared as a set.
      const listed = (recording: typeof typed.recording) =>
        recording
          .calls({ method: "readDirectoryEntries" })
          .map((call) => call.path)
          .sort();
      expect(listed(untyped.recording)).toEqual(listed(typed.recording));
      expect(typed.recording.counts(at("linked"))).toEqual({ lstat: 1 });
      expect(untyped.recording.counts(at("linked"))).toEqual({ lstat: 1 });
    }).pipe(Effect.provide(NodeServices.layer), Effect.scoped),
  );

  it.effect("enters a directory the listing reports as a link when lstat reports a directory", () =>
    Effect.gen(function* () {
      const host = yield* EffectFileSystem.FileSystem;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const outside = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const at = (...segments: ReadonlyArray<string>) => path.join(root, ...segments);
      yield* host.makeDirectory(at(".git"));
      yield* host.writeFileString(at("AGENTS.md"), "# Workspace\n");
      yield* host.makeDirectory(at("docs"));
      yield* host.writeFileString(at("docs", "AGENTS.md"), "# Docs\n");
      yield* host.writeFileString(path.join(outside, "AGENTS.md"), "# Outside\n");
      yield* host.symlink(outside, at("linked"));
      const observe = Effect.gen(function* () {
        const recording = yield* FileSystemRecorder;
        recording.reset();
        const snapshot = yield* observeAt(root, {
          configuredAgents: ["claude-code"],
          symlinkSupported: true,
        });
        expect(recording.calls({ path: at("docs"), method: "readDirectoryEntries" })).toHaveLength(
          1,
        );
        expect(recording.counts(at("linked"))).toEqual({ lstat: 1 });
        expect([...snapshot.status.roots].sort()).toEqual([at("docs"), root].sort());
        return recording.calls({ path: at("docs"), method: "lstat" }).length;
      });
      const ordinary = yield* recorded(observe);
      const reparse = yield* recordedOver(ReparsePointListings(new Set([at("docs")])))(observe);
      // Both projections admit the directory's own instruction file. Only a link
      // dirent requires the extra lstat to decide whether discovery may enter it.
      expect(reparse).toBe(ordinary + 1);
    }).pipe(Effect.provide(NodeServices.layer), Effect.scoped),
  );
});
