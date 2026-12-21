import { NativeEntryRemoval } from "@agentxm/workspace-kernel/locations";
// @effect-diagnostics anyUnknownInErrorContext:off — lint converts opaque read-model failures into fact-only findings at this boundary
/**
 * `LintWorkspaceBuild` — single helper that produces both the per-rule
 * `WorkspaceRuleContext` and the flat `LintWorkspaceView` projection a lint
 * run needs, sharing one `WorkspaceReadModelLive` setup.
 *
 * `LintWorkspaceView` exposes `installedSkills: InstalledSkillInfo[]` and
 * `installedPacks: InstalledPackInfo[]` with per-provenance `displayRoot`s:
 *
 *   Registry-installed native skill: `agent_extensions/<source>/<@owner>/skills/<name>/src/`
 *   Portable acquired skill:         `agent_extensions/<family>/<owner>/skills/<name>/`
 *   Registry pack:                   `agent_extensions/<source>/<@owner>/packs/<name>/`
 *                                    (NO `src/` — matches the on-disk layout.)
 *
 * The companion `WorkspaceRuleContext` is scoped to project or user.
 * User-scope resolution uses `.axm/workspace/` under `$AXM_USER_HOME` when set,
 * otherwise under `$HOME`; a follow-up owns the broader XDG story.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Path from "effect/Path";
import type { NativeDirectoryInputs } from "@agentxm/workspace-kernel/locations";
import {
  type WorkspaceReadModel,
  USER_WORKSPACE_DIRECTORY,
  packMemberBindings,
  type DesiredStateGraph,
  type LockfileReadError,
  type SettingsReadError,
  type ObservedMcpServer,
  type ObservedPack,
  type ObservedSkill,
  type ObservedSubagent,
  type WorkspaceHookRecord,
  type WorkspaceKnowledgeBundleRecord,
  type WorkspaceMcpServerRecord,
  type WorkspacePackRecord,
  type WorkspaceRuleRecord,
  type WorkspaceSkillRecord,
  type WorkspaceSubagentRecord,
  type PackMemberBinding,
  acquiredExtensionDisplayPathFromLockEntry,
  type LockEntry,
  type SkillLockEntry,
  acquiredRootDisplayPath,
  recordedManagedOutputRows,
} from "@agentxm/workspace-kernel/workspace-state";
import { AXM_DIR_NAME, isRelativeWithin } from "@agentxm/host-primitives";
import {
  type ManifestRuleContext,
  type HookContent,
  type KnowledgeRuleContext,
  type McpServerContent,
  type RuleContent,
  type SubagentContent,
  type InstalledSkillInfo,
  type InstalledPackInfo,
  makePlatformFileAccessor,
} from "@agentxm/extension-content/lint";
import type {
  InstalledExtensionManifest,
  WorkspaceInstructionAccessor,
  WorkspaceHealthFailure,
  WorkspaceManagedOutputsAccessor,
  WorkspaceRuleContext,
  UnknownAxmFence,
} from "../../workspace-context.js";
import { parseRegistrySourceRef } from "@agentxm/extension-model/unstable/extensions/registry-source";
import {
  inspectKnowledgePackage,
  type KnowledgeInspection,
} from "@agentxm/extension-content/knowledge";
import {
  observeInstructionProjection,
  observeManagedOutputDigest,
  recordedManagedOutputs,
  ProjectionIoFailed,
  resolveInstructionsConfig,
  type ManagedOutputDigestObservation,
} from "@agentxm/workspace-kernel/projection";
import { fenceSyntaxForTarget, scanUnknownFences } from "@agentxm/workspace-kernel/agent-adapters";

import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import { readManifestJson, readManifestJsonCapture } from "./manifest-json.js";
import type {
  ExtensionTypePlural,
  ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { OfficialAxmSkillAssessment } from "@agentxm/workspace-kernel/resolution";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";

// -----------------------------------------------------------------------------
// LintWorkspaceView
// -----------------------------------------------------------------------------

/**
 * Flat projection of the workspace read model that the lint accessor builders
 * consume. `buildSkillRuleContexts` reads `installedSkills`;
 * `buildPackRuleContexts` reads `installedPacks`.
 *
 * @experimental This API is unstable and may change without notice.
 */
interface LintWorkspaceView {
  readonly installedSkills: ReadonlyArray<InstalledSkillInfo>;
  readonly installedPacks: ReadonlyArray<InstalledPackInfo>;
  readonly subagentContexts: ReadonlyArray<ManifestRuleContext<SubagentContent>>;
  readonly mcpServerContexts: ReadonlyArray<ManifestRuleContext<McpServerContent>>;
  readonly hookContexts: ReadonlyArray<ManifestRuleContext<HookContent>>;
  readonly ruleContexts: ReadonlyArray<ManifestRuleContext<RuleContent>>;
  readonly knowledgeContexts: ReadonlyArray<KnowledgeRuleContext>;
}

// -----------------------------------------------------------------------------
// buildLintWorkspace
// -----------------------------------------------------------------------------

/**
 * Inspect a Knowledge package using the manifest text observed through the same file accessor.
 */
type KnowledgePackageInspector = (
  packageRoot: string,
  options?: Parameters<typeof inspectKnowledgePackage>[1],
) => Effect.Effect<
  { readonly inspection: KnowledgeInspection },
  unknown,
  FileSystem.FileSystem | Path.Path
>;

/**
 * Argument shape for `buildLintWorkspace`.
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface BuildLintWorkspaceArgs {
  /** The full workspace report returns managed instructions as well as package findings. */
  readonly reportInstructions?: true;
  /** Selected extensions, including required contributors; omitted for workspace lint. */
  readonly selectsExtension?: (type: ExtensionType, name: string) => boolean;
  readonly nativeDirectoryInputs: NativeDirectoryInputs;
  readonly platform: {
    readonly fs: FileSystem.FileSystem;
    readonly path: Path.Path;
  };
  readonly workspaceRoot: string;
  /**
   * Home directory anchoring user-scope paths.
   */
  readonly userHome: string;
  readonly scope: "project" | "user";
  /** The filesystem is a materialized Git-index snapshot, not the live workspace. */
  readonly gitIndexView?: boolean;
  /**
   * Optional `displayRoot` override for the `WorkspaceRuleContext`. Defaults
   * to `""` (accessor-relative paths render under the workspace root).
   */
  readonly displayRoot?: string;
  /**
   * The desired-state graph binds MCP source aliases and determines Pack membership
   * and activation. If it is unreadable, no MCP package is attributed by name.
   */
  readonly desiredState?: DesiredStateGraph;
  /** The caller's one assessment of the official AXM skill for this run. */
  readonly officialAxmSkill?: Effect.Effect<OfficialAxmSkillAssessment, WorkspaceHealthFailure>;
  /** Caller-bound effective workspace owner accessor. */
  readonly owner?: Effect.Effect<Option.Option<Handle>>;
  /** Caller-bound read-back currency for aggregate managed output units. */
  readonly managedOutputs?: WorkspaceManagedOutputsAccessor;
  /** Test seam for proving one package inspection per selected bundle. */
  readonly inspectKnowledge?: KnowledgePackageInspector;
  /**
   * Whether an extension's own artifact and content rules defer, because its
   * canonical tree is absent and a workspace rule already reports that
   * absence. A deferred extension gets no per-extension rule context;
   * workspace rules still see its manifest.
   */
  readonly defersExtensionRules?: (type: ExtensionType, name: string) => boolean;
  readonly readModel: WorkspaceReadModel;
}

/**
 * The combined output of `buildLintWorkspace`: the per-rule
 * `WorkspaceRuleContext` plus the flat `LintWorkspaceView`.
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface LintWorkspaceBuild {
  readonly observedPackages: ReadonlyArray<{
    readonly type: ExtensionType;
    readonly name: string;
    readonly manifestPath: string;
    readonly observed: boolean;
  }>;
  readonly rule: WorkspaceRuleContext;
  readonly view: LintWorkspaceView;
}

/**
 * Build the per-rule `WorkspaceRuleContext` and the flat `LintWorkspaceView`
 * from the caller's selected workspace read model.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const buildLintWorkspace = (
  args: BuildLintWorkspaceArgs,
): Effect.Effect<LintWorkspaceBuild, SettingsReadError | LockfileReadError, NativeEntryRemoval> => {
  const platformLayer = Layer.mergeAll(
    Layer.succeed(FileSystem.FileSystem, args.platform.fs),
    Layer.succeed(Path.Path, args.platform.path),
  );
  return Effect.gen(function* () {
    const readModel = args.readModel;
    const axmDir =
      args.scope === "user"
        ? args.platform.path.join(
            args.userHome,
            AXM_DIR_NAME,
            USER_WORKSPACE_DIRECTORY,
            AXM_DIR_NAME,
          )
        : args.platform.path.join(args.workspaceRoot, AXM_DIR_NAME);
    const members = (type: Parameters<typeof packMemberBindings>[2]) =>
      args.desiredState === undefined
        ? []
        : packMemberBindings(args.desiredState, args.scope, type);
    const instructions = yield* makeInstructionAccessor({
      nativeDirectoryInputs: args.nativeDirectoryInputs,
      platform: args.platform,
      workspaceRoot: args.workspaceRoot,
      scope: args.scope,
      readModel,
      gitIndexView: args.gitIndexView === true,
    });
    // The report already requires these typed directory entries. Selecting them
    // before the package view also supplies native-container names from that listing.
    if (args.reportInstructions) yield* instructions.snapshot;
    const projection = yield* buildLintWorkspaceView({
      platform: args.platform,
      workspaceRoot: args.workspaceRoot,
      readModel,
      members,
      desiredState: args.desiredState,
      scope: args.scope,
      inspectKnowledge: args.inspectKnowledge ?? inspectKnowledgePackage,
      defersExtensionRules: args.defersExtensionRules ?? (() => false),
      selectsExtension: args.selectsExtension ?? (() => true),
    });
    const rule: WorkspaceRuleContext = {
      subject: { root: args.workspaceRoot, scope: args.scope },
      workspace: readModel,
      axmDirExists: args.platform.fs.exists(axmDir).pipe(Effect.catch(() => Effect.succeed(false))),
      instructions,
      ...(yield* makeProjectionOutputAccessors({
        platform: args.platform,
        workspaceRoot: args.workspaceRoot,
        readModel,
      })),
      // The projection already read every installed manifest; hand the same
      // values to workspace rules rather than re-reading them per rule.
      installedExtensions: { manifests: Effect.succeed(projection.installedManifests) },
      ...(args.owner === undefined ? {} : { owner: args.owner }),
      ...(args.managedOutputs === undefined ? {} : { managedOutputs: args.managedOutputs }),
      ...(args.officialAxmSkill === undefined ? {} : { officialAxmSkill: args.officialAxmSkill }),
      displayRoot: args.displayRoot ?? "",
    };
    return { rule, view: projection.view, observedPackages: projection.observedPackages };
  }).pipe(Effect.provide(platformLayer));
};

/**
 * The instruction rules share one observation per lint run: roots are
 * discovered and the plan is expanded once, and every rule reads target and
 * `.gitignore` facts from the same snapshot.
 */
const makeInstructionAccessor = (args: {
  readonly nativeDirectoryInputs: NativeDirectoryInputs;
  readonly platform: {
    readonly fs: FileSystem.FileSystem;
    readonly path: Path.Path;
  };
  readonly workspaceRoot: string;
  readonly scope: "project" | "user";
  readonly readModel: WorkspaceReadModel;
  readonly gitIndexView: boolean;
}): Effect.Effect<WorkspaceInstructionAccessor, never, NativeEntryRemoval> =>
  Effect.gen(function* () {
    const platformLayer = Layer.mergeAll(
      Layer.succeed(FileSystem.FileSystem, args.platform.fs),
      Layer.succeed(Path.Path, args.platform.path),
      Layer.succeed(NativeEntryRemoval, yield* NativeEntryRemoval),
    );
    const snapshot = yield* Effect.cached(
      Effect.gen(function* () {
        const settings = yield* args.readModel.state.settings.pipe(
          Effect.catch(() => Effect.succeed(Option.none())),
        );
        if (Option.isNone(settings)) return Option.none();
        const rawConfig = Option.fromUndefinedOr(settings.value.instructionFiles);
        if (Option.isNone(rawConfig) || rawConfig.value === false) return Option.none();
        // An unreadable lockfile is reported by its own rule; observe without rows.
        const lockfile = yield* args.readModel.state.lockfile.pipe(
          Effect.catch(() => Effect.succeed(Option.none())),
        );
        return Option.some(
          yield* observeInstructionProjection({
            rows: recordedManagedOutputRows(
              Option.getOrUndefined(lockfile)?.projections,
              "instructions",
            ),
            nativeDirectoryInputs: args.nativeDirectoryInputs,
            workspaceRoot: args.workspaceRoot,
            scope: args.scope,
            configuredAgents: settings.value.agents ?? [],
            config: resolveInstructionsConfig(rawConfig.value),
            gitIndexView: args.gitIndexView,
          }).pipe(Effect.provide(platformLayer)),
        );
      }),
    );
    return { snapshot };
  });

/**
 * Recorded projection units and the files that carry regions, observed once
 * per lint run. The region target is the configured canonical instruction
 * file, whether or not instruction-file management is enabled, because Rules
 * and Knowledge regions are written there either way.
 */
const makeProjectionOutputAccessors = (args: {
  readonly platform: {
    readonly fs: FileSystem.FileSystem;
    readonly path: Path.Path;
  };
  readonly workspaceRoot: string;
  readonly readModel: WorkspaceReadModel;
}): Effect.Effect<{
  readonly projectionOutputs: Effect.Effect<
    ReadonlyArray<Result.Result<ManagedOutputDigestObservation, ProjectionIoFailed>>
  >;
  readonly unknownFences: Effect.Effect<
    ReadonlyArray<Result.Result<UnknownAxmFence, ProjectionIoFailed>>
  >;
}> =>
  Effect.gen(function* () {
    const { fs, path } = args.platform;
    const instructionTarget = yield* Effect.cached(
      args.readModel.state.settings.pipe(
        Effect.map((settings) => {
          const raw = Option.getOrUndefined(settings)?.instructionFiles;
          const { fileName } = resolveInstructionsConfig(raw === false ? undefined : raw);
          const relative = path.relative(
            args.workspaceRoot,
            path.resolve(args.workspaceRoot, fileName),
          );
          return relative === "" || !isRelativeWithin(path, relative)
            ? Option.none<string>()
            : Option.some(relative.split(path.sep).join("/"));
        }),
        Effect.catch(() => Effect.succeed(Option.none<string>())),
      ),
    );
    const projectionOutputs = yield* Effect.cached(
      Effect.gen(function* () {
        // An unreadable lockfile is reported by its own rule; compare nothing.
        const lockfile = yield* args.readModel.state.lockfile.pipe(
          Effect.catch(() => Effect.succeed(Option.none())),
        );
        const units = recordedManagedOutputs({
          projections: Option.getOrUndefined(lockfile)?.projections,
          instructionTarget: yield* instructionTarget,
        });
        const observed = yield* Effect.forEach(
          units,
          (unit) =>
            observeManagedOutputDigest({ workspaceRoot: args.workspaceRoot, unit }).pipe(
              // Malformed fences are reported by `workspace/projection-ownership-valid`.
              Effect.catchTag("ManagedRegionViolation", () => Effect.succeedNone),
              // One unreadable unit must not hide the others.
              Effect.result,
            ),
          { concurrency: 1 },
        );
        return observed.flatMap(
          (
            entry,
          ): ReadonlyArray<Result.Result<ManagedOutputDigestObservation, ProjectionIoFailed>> =>
            Result.isFailure(entry)
              ? [Result.fail(entry.failure)]
              : Option.isSome(entry.success)
                ? [Result.succeed(entry.success.value)]
                : [],
        );
      }).pipe(
        Effect.provideService(FileSystem.FileSystem, fs),
        Effect.provideService(Path.Path, path),
      ),
    );
    const fencesIn = (
      relative: string,
    ): Effect.Effect<ReadonlyArray<Result.Result<UnknownAxmFence, ProjectionIoFailed>>> =>
      Option.match(fenceSyntaxForTarget(relative), {
        onNone: () => Effect.succeed([]),
        onSome: (syntax) =>
          fs.readFileString(path.join(args.workspaceRoot, relative)).pipe(
            Effect.map((content) =>
              scanUnknownFences(content, syntax).map(({ name, line, edge }) =>
                Result.succeed({ path: relative, line, name, edge }),
              ),
            ),
            Effect.catch((cause) =>
              Effect.succeed(
                cause.reason._tag === "NotFound"
                  ? []
                  : [Result.fail(new ProjectionIoFailed({ path: relative, step: "read", cause }))],
              ),
            ),
          ),
      });
    const unknownFences = yield* Effect.cached(
      Effect.gen(function* () {
        const target = yield* instructionTarget;
        const files = [...Option.toArray(target), ".gitignore"];
        const found = yield* Effect.forEach(files, fencesIn, { concurrency: 1 });
        return found.flat();
      }),
    );
    return { projectionOutputs, unknownFences };
  });

// -----------------------------------------------------------------------------
// LintWorkspaceView projection (internal)
// -----------------------------------------------------------------------------

interface BuildLintWorkspaceViewArgs {
  readonly desiredState: DesiredStateGraph | undefined;
  readonly selectsExtension: (type: ExtensionType, name: string) => boolean;
  readonly platform: {
    readonly fs: FileSystem.FileSystem;
    readonly path: Path.Path;
  };
  readonly workspaceRoot: string;
  readonly readModel: WorkspaceReadModel;
  /** The graph-bound Pack members of one type, for the read model to shape. */
  readonly members: (
    type: Parameters<typeof packMemberBindings>[2],
  ) => ReadonlyArray<PackMemberBinding>;
  readonly scope: "project" | "user";
  readonly inspectKnowledge: KnowledgePackageInspector;
  readonly defersExtensionRules: (type: ExtensionType, name: string) => boolean;
}

/**
 * A per-extension rule context paired with the identity the workspace-level
 * accessor needs: the extension's workspace name and the path of the manifest
 * the projection read. The `LintWorkspaceView` keeps only the contexts; the
 * `installedExtensions` accessor keeps only the manifests.
 */
interface NamedContext<C> {
  readonly name: string;
  readonly manifestPath: string;
  readonly context: C;
}

interface NamedSkill {
  readonly name: string;
  readonly manifestPath: string;
  readonly info: InstalledSkillInfo;
}

interface NamedPack {
  readonly record: WorkspacePackRecord;
  readonly info: InstalledPackInfo;
}

/** Combined output of the workspace projection. */
interface LintWorkspaceProjection {
  readonly observedPackages: LintWorkspaceBuild["observedPackages"];
  readonly view: LintWorkspaceView;
  readonly installedManifests: ReadonlyArray<InstalledExtensionManifest>;
}

const joinManifestPath = (root: string, filename: string): string =>
  root === "" || root === "." ? filename : `${root}/${filename}`;

const buildLintWorkspaceView = (
  args: BuildLintWorkspaceViewArgs,
): Effect.Effect<
  LintWorkspaceProjection,
  SettingsReadError | LockfileReadError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const withMembers = <Row>(
      records: Effect.Effect<ReadonlyArray<Row>, SettingsReadError | LockfileReadError>,
      members: Effect.Effect<ReadonlyArray<Row>, SettingsReadError | LockfileReadError>,
    ) => Effect.all([records, members]).pipe(Effect.map((rows) => rows.flat()));
    const model = args.readModel;
    const [skills, packs, subagents, mcpServers, hooks, rules, knowledge] = yield* Effect.all(
      [
        withMembers(model.skills.records, model.skills.packMemberRows(args.members("skill"))),
        model.packs.records,
        withMembers(
          model.subagents.records,
          model.subagents.packMemberRows(args.members("subagent")),
        ),
        model.mcpServers.connections(args.desiredState).pipe(Effect.map((rows) => rows.records)),
        withMembers(model.hooks.records, model.hooks.packMemberRows(args.members("hook"))),
        withMembers(model.rules.records, model.rules.packMemberRows(args.members("rule"))),
        withMembers(
          model.knowledge.records,
          model.knowledge.packMemberRows(args.members("knowledge")),
        ),
      ],
      // eslint-disable-next-line axm-policy/no-unbounded-io -- fixed per-type row set
      { concurrency: "unbounded" },
    );
    const namedSkills = skills.flatMap((skill): ReadonlyArray<NamedSkill> => {
      if (!args.selectsExtension("skill", skill.key.name)) return [];
      const built = installedSkillToInfo(args, skill);
      return built === undefined
        ? []
        : [
            {
              name: skill.key.name,
              manifestPath: joinManifestPath(
                built.packageDisplayRoot,
                manifestFilenameForType("skill"),
              ),
              info: built.info,
            },
          ];
    });
    const installedPacks = packs.flatMap((pack): ReadonlyArray<NamedPack> => {
      if (!args.selectsExtension("pack", pack.key.name)) return [];
      const info = installedPackToInfo(args, pack);
      return info === undefined ? [] : [{ record: pack, info }];
    });
    const namedSubagents = subagents.flatMap((subagent) => {
      if (!args.selectsExtension("subagent", subagent.key.name)) return [];
      const context = installedSubagentToContext(args, subagent);
      return context === undefined
        ? []
        : [namedContext(subagent.key.name, context, manifestFilenameForType("subagent"))];
    });
    const namedMcpServers = mcpServers.flatMap((mcpServer) => {
      if (!args.selectsExtension("mcp-server", mcpServer.key.name)) return [];
      const context = installedMcpServerToContext(args, mcpServer);
      return context === undefined
        ? []
        : [namedContext(mcpServer.key.name, context, manifestFilenameForType("mcp-server"))];
    });
    const namedHooks = hooks.flatMap((hook) => {
      if (!args.selectsExtension("hook", hook.key.name)) return [];
      const context = installedHookToContext(args, hook);
      return context === undefined
        ? []
        : [namedContext(hook.key.name, context, manifestFilenameForType("hook"))];
    });
    const namedRules = rules.flatMap((rule) => {
      if (!args.selectsExtension("rule", rule.key.name)) return [];
      const context = installedRuleToContext(args, rule);
      return context === undefined
        ? []
        : [namedContext(rule.key.name, context, manifestFilenameForType("rule"))];
    });
    const namedKnowledge = knowledge.flatMap((bundle) => {
      if (!args.selectsExtension("knowledge", bundle.key.name)) return [];
      const context = installedKnowledgeToContext(args, bundle);
      return context === undefined
        ? []
        : [namedContext(bundle.key.name, context, manifestFilenameForType("knowledge"))];
    });

    const [
      skillsWithJson,
      installedPacksWithJson,
      subagentsWithJson,
      mcpServersWithJson,
      hooksWithJson,
      rulesWithJson,
      knowledgeWithJson,
    ] = yield* Effect.all(
      [
        populateSkillManifestJson(namedSkills),
        populatePackManifestJson(installedPacks),
        populateSubagentManifestJson(namedSubagents),
        populateMcpServerManifestJson(namedMcpServers),
        populateHookManifestJson(namedHooks),
        populateRuleManifestJson(namedRules),
        populateKnowledgeManifestJson(namedKnowledge, args),
      ],
      { concurrency: 1 },
    );

    const installedManifests: ReadonlyArray<InstalledExtensionManifest> = [
      ...skillsWithJson.map((entry): InstalledExtensionManifest => ({
        extensionType: "skill",
        name: entry.name,
        manifestPath: entry.manifestPath,
        manifestJson: entry.info.skillJson,
      })),
      ...toManifests("subagent", subagentsWithJson, (c) => c.subject.subagentJson),
      ...toManifests("mcp-server", mcpServersWithJson, (c) => c.subject.mcpServerJson),
      ...toManifests("hook", hooksWithJson, (c) => c.subject.hookJson),
      ...toManifests("rule", rulesWithJson, (c) => c.subject.ruleJson),
      ...toManifests("knowledge", knowledgeWithJson, (c) => c.subject.knowledgeJson),
    ];
    // Only per-extension rule contexts defer; the manifests above still
    // cover every selected installed extension.
    const inspected =
      (type: ExtensionType) =>
      (entry: { readonly name: string }): boolean =>
        !args.defersExtensionRules(type, entry.name);
    const portableObserved = new Map(
      yield* Effect.forEach(
        skillsWithJson.filter((entry) => !entry.info.isNative),
        (entry) =>
          entry.info.files.readBytes("SKILL.md").pipe(
            Effect.match({ onFailure: () => false, onSuccess: () => true }),
            Effect.map(
              (observed) =>
                [
                  entry.name,
                  { observed, path: joinManifestPath(entry.info.displayRoot, "SKILL.md") },
                ] as const,
            ),
          ),
        { concurrency: 16 },
      ),
    );
    return {
      view: {
        installedSkills: skillsWithJson.filter(inspected("skill")).map((entry) => entry.info),
        installedPacks: installedPacksWithJson
          .filter((entry) => !args.defersExtensionRules("pack", entry.record.key.name))
          .map((entry) => entry.info),
        subagentContexts: subagentsWithJson
          .filter(inspected("subagent"))
          .map((entry) => entry.context),
        mcpServerContexts: mcpServersWithJson
          .filter(inspected("mcp-server"))
          .map((entry) => entry.context),
        hookContexts: hooksWithJson.filter(inspected("hook")).map((entry) => entry.context),
        ruleContexts: rulesWithJson.filter(inspected("rule")).map((entry) => entry.context),
        knowledgeContexts: knowledgeWithJson
          .filter(inspected("knowledge"))
          .map((entry) => entry.context),
      },
      installedManifests,
      observedPackages: [
        ...installedManifests.map((entry) => ({
          type: entry.extensionType,
          name: entry.name,
          manifestPath:
            entry.extensionType === "skill"
              ? (portableObserved.get(entry.name)?.path ?? entry.manifestPath)
              : entry.manifestPath,
          observed:
            entry.extensionType === "skill" && portableObserved.has(entry.name)
              ? portableObserved.get(entry.name)?.observed === true
              : entry.manifestJson !== undefined,
        })),
        ...installedPacksWithJson.map((entry) => ({
          type: entry.record.key.type,
          name: entry.record.key.name,
          manifestPath: joinManifestPath(entry.info.displayRoot, manifestFilenameForType("pack")),
          observed: entry.info.packJson !== undefined,
        })),
      ],
    };
  });

const namedContext = <C extends { readonly displayRoot: string }>(
  name: string,
  context: C,
  manifestFilename: string,
): NamedContext<C> => ({
  name,
  manifestPath: joinManifestPath(context.displayRoot, manifestFilename),
  context,
});

const toManifests = <C>(
  extensionType: InstalledExtensionManifest["extensionType"],
  entries: ReadonlyArray<NamedContext<C>>,
  manifestJson: (context: C) => unknown,
): ReadonlyArray<InstalledExtensionManifest> =>
  entries.map((entry) => ({
    extensionType,
    name: entry.name,
    manifestPath: entry.manifestPath,
    manifestJson: manifestJson(entry.context),
  }));

const populateSkillManifestJson = (
  namedSkills: ReadonlyArray<NamedSkill>,
): Effect.Effect<ReadonlyArray<NamedSkill>> =>
  Effect.forEach(
    namedSkills,
    (entry) =>
      Effect.gen(function* () {
        if (!entry.info.isNative) {
          return entry;
        }
        const skillJson = yield* readManifestJson(
          entry.info.packageFiles,
          manifestFilenameForType("skill"),
        );
        return { ...entry, info: { ...entry.info, skillJson } };
      }),
    { concurrency: 16 },
  );

const populateSubagentManifestJson = (
  entries: ReadonlyArray<NamedContext<ManifestRuleContext<SubagentContent>>>,
): Effect.Effect<ReadonlyArray<NamedContext<ManifestRuleContext<SubagentContent>>>> =>
  Effect.forEach(
    entries,
    (entry) =>
      Effect.gen(function* () {
        const subagentJson = yield* readManifestJson(
          entry.context.files,
          manifestFilenameForType("subagent"),
        );
        return { ...entry, context: { ...entry.context, subject: { subagentJson } } };
      }),
    { concurrency: 16 },
  );

const populateMcpServerManifestJson = (
  entries: ReadonlyArray<NamedContext<ManifestRuleContext<McpServerContent>>>,
): Effect.Effect<ReadonlyArray<NamedContext<ManifestRuleContext<McpServerContent>>>> =>
  Effect.forEach(
    entries,
    (entry) =>
      Effect.gen(function* () {
        const mcpServerJson = yield* readManifestJson(
          entry.context.files,
          manifestFilenameForType("mcp-server"),
        );
        return { ...entry, context: { ...entry.context, subject: { mcpServerJson } } };
      }),
    { concurrency: 16 },
  );

const populateHookManifestJson = (
  entries: ReadonlyArray<NamedContext<ManifestRuleContext<HookContent>>>,
): Effect.Effect<ReadonlyArray<NamedContext<ManifestRuleContext<HookContent>>>> =>
  Effect.forEach(
    entries,
    (entry) =>
      Effect.gen(function* () {
        const hookJson = yield* readManifestJson(
          entry.context.files,
          manifestFilenameForType("hook"),
        );
        return { ...entry, context: { ...entry.context, subject: { hookJson } } };
      }),
    { concurrency: 16 },
  );

const populateRuleManifestJson = (
  entries: ReadonlyArray<NamedContext<ManifestRuleContext<RuleContent>>>,
): Effect.Effect<ReadonlyArray<NamedContext<ManifestRuleContext<RuleContent>>>> =>
  Effect.forEach(
    entries,
    (entry) =>
      Effect.gen(function* () {
        const ruleJson = yield* readManifestJson(
          entry.context.files,
          manifestFilenameForType("rule"),
        );
        return { ...entry, context: { ...entry.context, subject: { ruleJson } } };
      }),
    { concurrency: 16 },
  );

/**
 * Read each bundle's manifest JSON and inspect its package. When the
 * inspection would read the very file just read, through the same filesystem,
 * it decodes that text instead, from the canonical scan's parse of the
 * identical text when the scan made one; otherwise it reads for itself.
 */
const populateKnowledgeManifestJson = (
  entries: ReadonlyArray<NamedContext<KnowledgeRuleContext>>,
  args: Pick<BuildLintWorkspaceViewArgs, "inspectKnowledge" | "platform">,
): Effect.Effect<
  ReadonlyArray<NamedContext<KnowledgeRuleContext>>,
  never,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.forEach(
    entries,
    (entry) =>
      Effect.gen(function* () {
        const filename = manifestFilenameForType("knowledge");
        const manifest = yield* readManifestJsonCapture(entry.context.files, filename);
        const knowledgeJson = manifest.json;
        const packageRoot = entry.context.packageRoot;
        const ambientFileSystem = yield* FileSystem.FileSystem;
        const readsSameFile =
          packageRoot !== undefined &&
          ambientFileSystem === args.platform.fs &&
          args.platform.path.resolve(packageRoot, filename) ===
            args.platform.path.join(packageRoot, filename);
        const handedText = readsSameFile ? manifest.text : Option.none<string>();
        const inspection =
          packageRoot === undefined
            ? undefined
            : yield* Option.match(handedText, {
                onNone: () => args.inspectKnowledge(packageRoot),
                onSome: (text) =>
                  args.inspectKnowledge(packageRoot, {
                    manifestText: text,
                  }),
              }).pipe(
                Effect.map((result) => result.inspection),
                Effect.catch(() => Effect.succeed(undefined)),
              );
        const subject = {
          knowledgeJson,
          ...(inspection === undefined ? {} : { inspection }),
        };
        return {
          ...entry,
          context: { ...entry.context, subject },
        };
      }),
    { concurrency: 16 },
  );

const populatePackManifestJson = (
  installedPacks: ReadonlyArray<NamedPack>,
): Effect.Effect<ReadonlyArray<NamedPack>> =>
  Effect.forEach(
    installedPacks,
    (entry) =>
      Effect.gen(function* () {
        const packJson = yield* readManifestJson(entry.info.files, manifestFilenameForType("pack"));
        return { ...entry, info: { ...entry.info, packJson } };
      }),
    { concurrency: 16 },
  );

/**
 * `InstalledSkillInfo` plus the workspace-relative root of the skill's
 * *package* (the directory holding `skill.json`). `InstalledSkillInfo.displayRoot`
 * points at the *content* root, which for native skills is the `src/`
 * sub-directory — so it cannot locate the manifest on its own.
 */
interface BuiltSkillInfo {
  readonly info: InstalledSkillInfo;
  readonly packageDisplayRoot: string;
}

const installedSkillToInfo = (
  args: BuildLintWorkspaceViewArgs,
  skill: WorkspaceSkillRecord,
): BuiltSkillInfo | undefined => {
  const observed = chooseObservedSkill(skill.observed);
  if (observed !== undefined) {
    const files = makePlatformFileAccessor(args.platform, observed.contentRoot);
    const packageRoot = observed.packageRoot ?? observed.contentRoot;
    return {
      info: {
        isNative: isNativeSkill(skill, observed),
        skillJson: undefined,
        displayRoot: relativeDisplayRoot(args, observed.contentRoot),
        files,
        packageFiles: makePlatformFileAccessor(args.platform, packageRoot),
      },
      packageDisplayRoot: relativeDisplayRoot(args, packageRoot),
    };
  }

  const locked = skill.locked;
  if (Option.isSome(locked)) {
    const info = buildAcquiredInstalledSkillInfo({
      platform: args.platform,
      workspaceRoot: args.workspaceRoot,
      scope: args.scope,
      lockEntry: locked.value.lockEntry,
      name: skill.key.name,
    });
    return {
      info,
      packageDisplayRoot: acquiredPackageDisplayRoot(
        args.scope,
        locked.value.lockEntry,
        "skills",
        skill.key.name,
      ),
    };
  }

  return undefined;
};

const installedPackToInfo = (
  args: BuildLintWorkspaceViewArgs,
  pack: WorkspacePackRecord,
): InstalledPackInfo | undefined => {
  const observed = chooseObservedPack(pack.observed);
  if (observed !== undefined) {
    return {
      packJson: undefined,
      displayRoot: relativeDisplayRoot(args, observed.contentRoot),
      files: makePlatformFileAccessor(args.platform, observed.contentRoot),
    };
  }

  const locked = pack.locked;
  if (Option.isSome(locked)) {
    const displayRoot = acquiredPackageDisplayRoot(
      args.scope,
      locked.value.lockEntry,
      "packs",
      pack.key.name,
    );
    return {
      packJson: undefined,
      displayRoot,
      files: makePlatformFileAccessor(
        args.platform,
        args.platform.path.resolve(args.workspaceRoot, displayRoot),
      ),
    };
  }

  return undefined;
};

const installedSubagentToContext = (
  args: BuildLintWorkspaceViewArgs,
  subagent: WorkspaceSubagentRecord,
): ManifestRuleContext<SubagentContent> | undefined => {
  const root = subagentPackageRoot(args, subagent);
  if (root === undefined) {
    return undefined;
  }
  return {
    subject: { subagentJson: undefined },
    files: makePlatformFileAccessor(args.platform, root),
    displayRoot: relativeDisplayRoot(args, root),
  };
};

const installedMcpServerToContext = (
  args: BuildLintWorkspaceViewArgs,
  mcpServer: WorkspaceMcpServerRecord,
): ManifestRuleContext<McpServerContent> | undefined => {
  const root = mcpServerPackageRoot(args, mcpServer);
  if (root === undefined) {
    return undefined;
  }
  return {
    subject: { mcpServerJson: undefined },
    files: makePlatformFileAccessor(args.platform, root),
    displayRoot: relativeDisplayRoot(args, root),
  };
};

const installedHookToContext = (
  args: BuildLintWorkspaceViewArgs,
  hook: WorkspaceHookRecord,
): ManifestRuleContext<HookContent> | undefined => {
  const root = canonicalPackageRoot(args, {
    name: hook.key.name,
    plural: "hooks",
    observed: hook.observed,
    locked: hook.locked,
    membershipOrigin: hook.membershipOrigin,
  });
  if (root === undefined) {
    return undefined;
  }
  return {
    subject: { hookJson: undefined },
    files: makePlatformFileAccessor(args.platform, root),
    displayRoot: relativeDisplayRoot(args, root),
  };
};

const installedRuleToContext = (
  args: BuildLintWorkspaceViewArgs,
  rule: WorkspaceRuleRecord,
): ManifestRuleContext<RuleContent> | undefined => {
  const root = canonicalPackageRoot(args, {
    name: rule.key.name,
    plural: "rules",
    observed: rule.observed,
    locked: rule.locked,
    membershipOrigin: rule.membershipOrigin,
  });
  if (root === undefined) {
    return undefined;
  }
  return {
    subject: { ruleJson: undefined },
    files: makePlatformFileAccessor(args.platform, root),
    displayRoot: relativeDisplayRoot(args, root),
  };
};

const installedKnowledgeToContext = (
  args: BuildLintWorkspaceViewArgs,
  bundle: WorkspaceKnowledgeBundleRecord,
): KnowledgeRuleContext | undefined => {
  const root = canonicalPackageRoot(args, {
    name: bundle.key.name,
    plural: "knowledge",
    observed: bundle.observed,
    locked: bundle.locked,
    membershipOrigin: bundle.membershipOrigin,
  });
  if (root === undefined) {
    return undefined;
  }
  return {
    subject: { knowledgeJson: undefined },
    files: makePlatformFileAccessor(args.platform, root),
    displayRoot: relativeDisplayRoot(args, root),
    packageRoot: root,
  };
};

/**
 * Locate an installed package's root the same way for every family whose
 * canonical layout is identity-qualified: prefer a scanned `packageRoot`, then
 * reconstruct the exact path from the accepted lock entry.
 *
 * Returns `undefined` when neither applies — the extension is
 * configured but not on disk in a location lint can read, which is
 * `workspace/configured-but-not-installed`'s finding to make, not a per-type
 * manifest rule's.
 */
const canonicalPackageRoot = (
  args: BuildLintWorkspaceViewArgs,
  subject: {
    readonly name: string;
    readonly plural: ExtensionTypePlural;
    readonly observed: ReadonlyArray<{ readonly packageRoot: string | null }>;
    readonly locked: Option.Option<{ readonly lockEntry: LockEntry }>;
    readonly membershipOrigin: { readonly _tag: string };
  },
): string | undefined => {
  const scanned = subject.observed.find((entry) => entry.packageRoot !== null);
  if (scanned?.packageRoot !== undefined && scanned.packageRoot !== null) {
    return scanned.packageRoot;
  }

  const locked = subject.locked;
  if (Option.isSome(locked)) {
    return args.platform.path.resolve(
      args.workspaceRoot,
      acquiredPackageDisplayRoot(args.scope, locked.value.lockEntry, subject.plural, subject.name),
    );
  }

  return undefined;
};

const chooseObservedSkill = (observed: ReadonlyArray<ObservedSkill>): ObservedSkill | undefined =>
  observed.find((entry) => entry.origin._tag !== "agent-skill-dir") ?? observed[0];

const chooseObservedPack = (observed: ReadonlyArray<ObservedPack>): ObservedPack | undefined =>
  observed[0];

const chooseObservedSubagent = (
  observed: ReadonlyArray<ObservedSubagent>,
): ObservedSubagent | undefined => observed.find((entry) => entry.packageRoot !== null);

const chooseObservedMcpServer = (
  observed: ReadonlyArray<ObservedMcpServer>,
): ObservedMcpServer | undefined => observed.find((entry) => entry.contentRoot !== null);

const subagentPackageRoot = (
  args: BuildLintWorkspaceViewArgs,
  subagent: WorkspaceSubagentRecord,
): string | undefined => {
  const observed = chooseObservedSubagent(subagent.observed);
  if (observed?.packageRoot !== undefined && observed.packageRoot !== null) {
    return observed.packageRoot;
  }

  const locked = subagent.locked;
  if (Option.isSome(locked)) {
    return args.platform.path.resolve(
      args.workspaceRoot,
      acquiredPackageDisplayRoot(
        args.scope,
        locked.value.lockEntry,
        "subagents",
        subagent.key.name,
      ),
    );
  }

  return undefined;
};

const mcpServerPackageRoot = (
  args: BuildLintWorkspaceViewArgs,
  mcpServer: WorkspaceMcpServerRecord,
): string | undefined => {
  const observed = chooseObservedMcpServer(mcpServer.observed);
  if (observed?.contentRoot !== undefined && observed.contentRoot !== null) {
    return observed.contentRoot;
  }

  const locked = mcpServer.locked;
  if (Option.isSome(locked)) {
    return args.platform.path.resolve(
      args.workspaceRoot,
      acquiredPackageDisplayRoot(
        args.scope,
        locked.value.lockEntry,
        "mcps",
        locked.value.lockEntry.identity.name,
      ),
    );
  }

  return undefined;
};

const isNativeSkill = (skill: WorkspaceSkillRecord, observed: ObservedSkill): boolean => {
  const locked = skill.locked;
  if (Option.isSome(locked)) {
    return locked.value.lockEntry.identity.owner !== undefined;
  }
  if (observed.origin._tag === "canonical-axm-skill") {
    return true;
  }
  if (skill.membershipOrigin._tag !== "direct") {
    return false;
  }
  const parsed = parseRegistrySourceRef(skill.membershipOrigin.declared.entry.source ?? "");
  return parsed !== undefined && parsed.type === "skills";
};

const relativeDisplayRoot = (
  args: Pick<BuildLintWorkspaceViewArgs, "platform" | "workspaceRoot">,
  absoluteRoot: string,
): string => args.platform.path.relative(args.workspaceRoot, absoluteRoot);

const acquiredPackageDisplayRoot = (
  scope: "project" | "user",
  entry: LockEntry,
  type: ExtensionTypePlural,
  name: string,
): string =>
  acquiredExtensionDisplayPathFromLockEntry(acquiredRootDisplayPath(scope), entry, type, name);

// -----------------------------------------------------------------------------
// Provenance → displayRoot helpers
// -----------------------------------------------------------------------------

/**
 * Compute the content `displayRoot` for an identity-qualified acquired skill.
 *
 * @experimental This API is unstable and may change without notice.
 */
const acquiredSkillDisplayRoot = (
  scope: "project" | "user",
  entry: SkillLockEntry,
  name: string,
): string => {
  const packageRoot = acquiredPackageDisplayRoot(scope, entry, "skills", name);
  return entry.identity.owner === undefined ? packageRoot : `${packageRoot}/src`;
};

/**
 * Options for building an `InstalledSkillInfo` from an accepted acquired skill.
 */
interface BuildAcquiredInstalledSkillInfoArgs {
  readonly platform: {
    readonly fs: FileSystem.FileSystem;
    readonly path: Path.Path;
  };
  readonly workspaceRoot: string;
  readonly scope: "project" | "user";
  readonly lockEntry: SkillLockEntry;
  readonly name: string;
}

/**
 * Build an `InstalledSkillInfo` rooted at its exact accepted identity-qualified path.
 *
 * @experimental This API is unstable and may change without notice.
 */
const buildAcquiredInstalledSkillInfo = (
  args: BuildAcquiredInstalledSkillInfoArgs,
): InstalledSkillInfo => {
  const packageRoot = args.platform.path.resolve(
    args.workspaceRoot,
    acquiredPackageDisplayRoot(args.scope, args.lockEntry, "skills", args.name),
  );
  const contentRoot =
    args.lockEntry.identity.owner === undefined
      ? packageRoot
      : args.platform.path.resolve(packageRoot, "src");
  return {
    isNative: args.lockEntry.identity.owner !== undefined,
    skillJson: undefined,
    displayRoot: acquiredSkillDisplayRoot(args.scope, args.lockEntry, args.name),
    files: makePlatformFileAccessor(args.platform, contentRoot),
    packageFiles: makePlatformFileAccessor(args.platform, packageRoot),
  };
};
