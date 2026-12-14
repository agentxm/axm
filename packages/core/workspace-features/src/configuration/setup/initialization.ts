import { isLexicallyWithin } from "@agentxm/host-primitives";
import { observeSetupOutputConcerns } from "./output-concerns.js";
import {
  type NativeOutputConcern,
  resolveInstructionTarget,
  observeInstructionProjection,
  withInstructionProjectionCapability,
  applyInstructionProjection,
  ProjectionOutputPosture,
  type InstructionMechanism,
} from "@agentxm/workspace-kernel/projection";
/**
 * Workspace initialization logic.
 *
 * Handles initial setup of project and user-scope workspaces: agent detection,
 * interactive agent selection, and settings/lockfile creation.
 *
 * @internal
 */

import {
  assertNativeMutationWithin,
  resolveNativeEntry,
  resolveNativeReferent,
  isGitManaged,
} from "@agentxm/workspace-kernel/locations";
import {
  setupSkillTargets,
  setupSkillPlanRows,
  type PlannedSkillEntries,
} from "./skill-targets.js";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { NativeWriteAuthority } from "@agentxm/workspace-kernel/agent-adapters";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import { type AgentDescriptor } from "@agentxm/extension-model/unstable/agents/types";

import {
  LOCKFILE_NAME,
  SETTINGS_FILENAME,
} from "@agentxm/extension-model/unstable/workspace-files";
import {
  LOCKFILE_VERSION,
  ensureWorkspaceTransientIgnores,
  writeLockfileAtPath,
  createDefaultSettings,
  type Settings,
  writeSettingsAtPath,
  type WorkspaceStateOptions,
  type LocatedWorkspace,
  locateWorkspace,
  resolveUserHome,
  LOCK_FILENAME,
  readLockfileAtPath,
  workspaceQuery,
  persistedWorkspaceLockfile,
  recordedProjectionRows,
  stageProjectionChanges,
  commitLockfileSnapshotUpdateAtPath,
  type Projections,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  WorkspaceInitializationInteraction,
  type SetupPlanAction,
  type SetupPlanRow,
} from "./initialization-interaction.js";
import {
  configuredAgentIds,
  isKnownConfigurableAgentId,
  selectSetupAgents,
  type SetupAgentCandidate,
  type SetupAgentSelection,
} from "./agent-selection.js";
import { protectWorkspacePath, recordFootprint } from "@agentxm/workspace-kernel/settlement";

import { configurationRefused } from "../errors.js";

const DEFAULT_INSTRUCTIONS_FILE = "AGENTS.md";
const DEFAULT_INSTRUCTIONS_GITIGNORE = true;

const INSTRUCTION_SOURCE_CANDIDATES = [
  DEFAULT_INSTRUCTIONS_FILE,
  "CLAUDE.md",
  "GEMINI.md",
  "QWEN.md",
  "replit.md",
  ".cursorrules",
] as const;

const DEFAULT_SETUP_SKILLS = {
  axm: {
    source: "workspace",
    enabled: true,
    origin: "bundled",
  },
} as const satisfies NonNullable<Settings["skills"]>;

interface SetupInstructionSourceChoice {
  readonly fileName: string;
  readonly exists: boolean;
  readonly lines: number;
  readonly content: Option.Option<string>;
}

const instructionValueFromSettings = (settings: Settings) => settings.instructionFiles;

const currentInstructionFileName = (settings: Settings): string => {
  const value = instructionValueFromSettings(settings);
  if (value === undefined || value === false) return DEFAULT_INSTRUCTIONS_FILE;
  return value.fileName ?? DEFAULT_INSTRUCTIONS_FILE;
};

const currentInstructionSyncEnabled = (settings: Settings): boolean => {
  const value = instructionValueFromSettings(settings);
  return value !== false;
};

const readFileOption = (filePath: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    return yield* fs.readFileString(filePath).pipe(
      Effect.map(Option.some),
      Effect.catch((cause) =>
        cause.reason._tag === "NotFound"
          ? Effect.succeed(Option.none<string>())
          : Effect.fail(
              configurationRefused({
                category: "validation",
                detail: `Cannot read instruction source candidate: ${filePath}`,
                cause,
              }),
            ),
      ),
    );
  });

const fileExists = (filePath: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    return yield* fs.exists(filePath).pipe(Effect.catch(() => Effect.succeed(false)));
  });

const lineCount = (content: string): number => {
  if (content.length === 0) return 0;
  return content.split(/\r\n|\r|\n/).length;
};

const instructionSourceChoices = (workspaceRoot: string, defaultFileName: string) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const names = [
      defaultFileName,
      ...INSTRUCTION_SOURCE_CANDIDATES.filter((candidate) => candidate !== defaultFileName),
    ];
    const uniqueNames = [...new Set(names)];
    return yield* Effect.forEach(
      uniqueNames,
      (fileName) =>
        Effect.gen(function* () {
          const content = yield* readFileOption(path.join(workspaceRoot, fileName));
          return {
            fileName,
            exists: Option.isSome(content),
            lines: Option.match(content, { onNone: () => 0, onSome: lineCount }),
            content,
          } satisfies SetupInstructionSourceChoice;
        }),
      // eslint-disable-next-line axm-policy/no-unbounded-io -- fixed instruction-source filename list
      { concurrency: "unbounded" },
    );
  });

const richestExistingInstructionFile = (
  choices: ReadonlyArray<SetupInstructionSourceChoice>,
): Option.Option<SetupInstructionSourceChoice> => {
  const existing = choices.filter(
    (choice) => Option.isSome(choice.content) && choice.content.value.length > 0,
  );
  if (existing.length === 0) return Option.none<SetupInstructionSourceChoice>();
  const ranked = [...existing].sort((a, b) => b.lines - a.lines);
  const first = ranked[0];
  return first === undefined ? Option.none<SetupInstructionSourceChoice>() : Option.some(first);
};

const sourceContentForApply = (args: {
  readonly selectedFileName: string;
  readonly choices: ReadonlyArray<SetupInstructionSourceChoice>;
}): Option.Option<string> => {
  const selected = args.choices.find((choice) => choice.fileName === args.selectedFileName);
  if (selected !== undefined && Option.isSome(selected.content)) return Option.none<string>();
  const richest = richestExistingInstructionFile(args.choices);
  return Option.match(richest, {
    onNone: () => Option.none<string>(),
    onSome: (choice) => choice.content,
  });
};

const writeSourceFileIfMissing = (args: {
  readonly workspaceRoot: string;
  readonly fileName: string;
  readonly content: Option.Option<string>;
  readonly dryRun: boolean;
}) =>
  Effect.gen(function* () {
    if (Option.isNone(args.content)) return Option.none<string>();
    const content = args.content.value;
    const path = yield* Path.Path;
    const fs = yield* FileSystem.FileSystem;
    const filePath = path.join(args.workspaceRoot, args.fileName);
    const exists = yield* fileExists(filePath);
    if (exists) return Option.none<string>();
    if (!args.dryRun) {
      const authority = yield* NativeWriteAuthority;
      yield* Effect.uninterruptible(
        Effect.gen(function* () {
          yield* protectWorkspacePath(filePath);
          yield* authority.createParentDirectories(filePath).pipe(
            Effect.mapError((error) =>
              configurationRefused({
                category: "internal",
                detail: `Failed to create instruction source directory: ${path.dirname(filePath)}`,
                cause: error,
              }),
            ),
          );
          yield* fs.writeFileString(filePath, content).pipe(
            Effect.mapError((error) =>
              configurationRefused({
                category: "internal",
                detail: `Failed to write instruction source file: ${filePath}`,
                cause: error,
              }),
            ),
          );
          yield* recordFootprint({ path: filePath, change: "created" });
        }),
      );
    }
    return Option.some(filePath);
  });

const instructionPlanAction = (mechanism: InstructionMechanism): SetupPlanAction => {
  switch (mechanism) {
    case "native":
      return "in sync";
    case "symlink":
      return "link";
    case "copy":
      return "copy";
    case "adapter":
    case "none":
      return "skip";
  }
};

/** The instruction-projection state the project lockfile records, decoded. */
type RecordedInstructions = Projections["instructions"];

const instructionRowsOf = (recorded: RecordedInstructions) =>
  recordedProjectionRows(
    recorded === undefined ? undefined : { instructions: recorded },
    "instructions",
  );

/**
 * The instruction-projection state the project lockfile records. Reading
 * decodes the lockfile, so a version this CLI does not read refuses setup
 * before it plans or writes anything.
 */
const readRecordedInstructions = workspaceQuery(
  persistedWorkspaceLockfile.pipe(
    Effect.map((document) => ({
      exists: Option.isSome(document),
      instructions: Option.getOrUndefined(document)?.projections?.instructions,
    })),
  ),
);

/**
 * The rows a plan read, for its own apply: an independent copy, so the apply
 * shares no map or row with the plan's observation.
 */
const transferredInstructionRows = (recorded: RecordedInstructions) =>
  instructionRowsOf(recorded === undefined ? undefined : structuredClone(recorded));

const instructionPlanRows = (args: {
  readonly symlinkSupported?: boolean;
  readonly workspaceRoot: string;
  readonly selectedAgents: ReadonlyArray<AgentDescriptor>;
  readonly sourceFileName: string;
  readonly sourceWillBeCreated: boolean;
  readonly sourceSeed: Option.Option<SetupInstructionSourceChoice>;
  readonly replaceUnrecorded: boolean;
  /** The source's presence as this call's candidate read observed it, if nothing has asked since. */
  readonly sourcePresence: Option.Option<boolean>;
}) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const { exists: lockfileExists, instructions: recordedInstructions } =
      yield* readRecordedInstructions;
    const snapshot = yield* observeInstructionProjection({
      ...(args.symlinkSupported === undefined ? {} : { symlinkSupported: args.symlinkSupported }),
      workspaceRoot: args.workspaceRoot,
      scope: "project",
      configuredAgents: args.selectedAgents.map((agent) => agent.id),
      config: { fileName: args.sourceFileName, gitignoreAliases: DEFAULT_INSTRUCTIONS_GITIGNORE },
      prospectiveRoots: args.sourceWillBeCreated ? [args.workspaceRoot] : [],
      rows: instructionRowsOf(recordedInstructions),
      replaceUnrecorded: args.replaceUnrecorded,
    }).pipe(Effect.withSpan("Setup.planInstructionProjection"));
    const deferred =
      !args.sourceWillBeCreated &&
      !(Option.isSome(args.sourcePresence)
        ? args.sourcePresence.value
        : yield* fileExists(path.join(args.workspaceRoot, args.sourceFileName)));
    const rows: Array<SetupPlanRow> = [
      {
        target: args.sourceFileName,
        action: deferred ? "skip" : args.sourceWillBeCreated ? "create" : "in sync",
        detail: Option.match(args.sourceSeed, {
          onNone: () =>
            ({ _tag: "instructionSource", ...(deferred ? { deferred: true } : {}) }) as const,
          onSome: (choice) => ({ _tag: "instructionSource", seededFrom: choice.fileName }) as const,
        }),
      },
    ];
    for (const item of snapshot.status.items) {
      if (item.mechanism === "none" || item.mechanism === "adapter") continue;
      const target = path.relative(args.workspaceRoot, item.targetFile);
      const existingIndex = rows.findIndex((row) => row.target === target);
      const existing = rows[existingIndex];
      if (existing !== undefined) {
        rows[existingIndex] = {
          ...existing,
          ...(existing.detail._tag === "instructionTarget"
            ? {
                detail: {
                  ...existing.detail,
                  agentName: `${existing.detail.agentName}, ${item.agentName}`,
                },
              }
            : {}),
          agentIds: [...new Set([...(existing.agentIds ?? []), item.agentId])],
        };
        continue;
      }
      const seeded = Option.isSome(args.sourceSeed) && args.sourceSeed.value.fileName === target;
      // A differing file AXM has no record of writing blocks setup unless the
      // caller asked to replace it; it is never silently preserved.
      const blocked = !seeded && item.ownership === "unowned" && !args.replaceUnrecorded;
      rows.push({
        target,
        agentIds: [item.agentId],
        change: blocked
          ? "unchanged"
          : seeded
            ? "updated"
            : item.ownership === "owned-current" || item.ownership === "owned-unrecorded-identical"
              ? "unchanged"
              : item.observedForm === "none"
                ? "created"
                : "updated",
        action: blocked
          ? "blocked"
          : !seeded &&
              (item.ownership === "owned-current" ||
                item.ownership === "owned-unrecorded-identical")
            ? "in sync"
            : instructionPlanAction(item.mechanism),
        detail: {
          _tag: "instructionTarget",
          agentName: item.agentName,
          ...(blocked ? { reason: item.details } : {}),
          ...(seeded ? { seededAlias: true } : blocked ? { blocked: true } : {}),
        },
      });
    }
    for (const item of snapshot.status.staleTargets)
      rows.push({
        target: path.relative(args.workspaceRoot, item.targetFile),
        action: "remove",
        detail: { _tag: "instructionTarget", agentName: item.agentName },
      });
    return { rows, recordedInstructions, lockfileExists };
  });

export const resolveInstructionSourcePath = (workspaceRoot: string, fileName: string) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    if (fileName.trim().length === 0 || fileName === "." || path.isAbsolute(fileName))
      return yield* configurationRefused({
        category: "validation",
        detail: "Instruction source must be a workspace-relative filename",
      });
    const target = path.resolve(workspaceRoot, fileName);
    if (!isLexicallyWithin(path, workspaceRoot, target))
      return yield* configurationRefused({
        category: "validation",
        detail: "Instruction source must be a writable workspace-relative file",
      });
    return target;
  });

const validateInstructionSource = (workspaceRoot: string, fileName: string) =>
  Effect.gen(function* () {
    const target = yield* resolveInstructionSourcePath(workspaceRoot, fileName);
    const entry = yield* assertNativeMutationWithin(workspaceRoot, target, "content").pipe(
      Effect.mapError((cause) =>
        configurationRefused({
          category: "validation",
          detail: "Instruction source must be a writable workspace-relative file",
          cause,
        }),
      ),
    );
    if (entry.kind === "directory")
      return yield* configurationRefused({
        category: "validation",
        detail: "Instruction source must be a file",
      });
  });

interface ResolvedSetupInstructions {
  readonly enabled: boolean;
  readonly fileName: string;
  readonly choices: ReadonlyArray<SetupInstructionSourceChoice>;
  readonly sourcePresence: Option.Option<boolean>;
}

const resolveInstructionSetup = <A, E, R>(
  args: {
    readonly selectedAgents: ReadonlyArray<AgentDescriptor>;
    readonly options: WorkspaceStateOptions;
    readonly existingSettings: Settings;
    readonly workspaceRoot: string;
  },
  use: (selected: ResolvedSetupInstructions, symlinkSupported?: boolean) => Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    // Unattended resolution takes the documented defaults: instruction sync
    // on, sourced from the default file. A preview resolves the same inputs
    // an approved unattended apply would, so it never asks and its candidate
    // is identical with or without preapproval.
    const unattended =
      args.options.nonInteractive === true ||
      args.options.yes === true ||
      args.options.preview === true;
    const interaction = yield* Effect.serviceOption(WorkspaceInitializationInteraction);
    const defaultSyncEnabled = currentInstructionSyncEnabled(args.existingSettings);
    const explicit = args.options.instructions;
    const path = yield* Path.Path;
    const defaultFileName =
      explicit !== undefined && explicit !== false
        ? path.normalize(explicit.fileName)
        : currentInstructionFileName(args.existingSettings);
    const syncEnabled =
      explicit !== undefined
        ? explicit !== false
        : unattended
          ? true
          : Option.isSome(interaction)
            ? yield* interaction.value.confirmInstructionSync({
                enabled: defaultSyncEnabled,
                defaultFileName,
                targetFiles: [
                  ...new Set(
                    args.selectedAgents.flatMap(({ instructions }) => {
                      const target = resolveInstructionTarget({
                        instructions,
                        sourceFileName: defaultFileName,
                        symlinkSupported: true,
                      });
                      return target.action === "write" || target.action === "native"
                        ? [target.relativeTarget]
                        : [];
                    }),
                  ),
                ],
              })
            : defaultSyncEnabled;
    if (syncEnabled) yield* validateInstructionSource(args.workspaceRoot, defaultFileName);
    const asksForSource =
      syncEnabled && explicit === undefined && !unattended && Option.isSome(interaction);
    const choose = (supported?: boolean) =>
      Effect.gen(function* () {
        const choices = syncEnabled
          ? yield* instructionSourceChoices(args.workspaceRoot, defaultFileName)
          : [];
        const selectedFileName = asksForSource
          ? yield* interaction.value.selectInstructionSource({
              defaultFileName,
              choices: choices.map(({ fileName, exists, lines }) => ({ fileName, exists, lines })),
            })
          : defaultFileName;

        if (syncEnabled && selectedFileName !== defaultFileName)
          yield* validateInstructionSource(args.workspaceRoot, selectedFileName);
        return yield* use(
          {
            enabled: syncEnabled,
            fileName: selectedFileName,
            choices,
            /**
             * Whether the selected source exists, as the candidate read just
             * observed it; none when a prompt has run since that read.
             */
            sourcePresence: asksForSource
              ? Option.none<boolean>()
              : Option.map(
                  Array.findFirst(choices, (choice) => choice.fileName === selectedFileName),
                  (choice) => choice.exists,
                ),
          },
          supported,
        );
      });
    return yield* syncEnabled && !asksForSource
      ? withInstructionProjectionCapability(args.workspaceRoot, choose)
      : choose();
  });

const applyProjectSetup = (args: {
  readonly localDir: string;
  readonly workspaceRoot: string;
  readonly settings: Settings;
  readonly sourceFileName: string;
  readonly sourceContent: Option.Option<string>;
  readonly sourceSeed: Option.Option<SetupInstructionSourceChoice>;
  readonly syncInstructions: boolean;
  readonly replaceUnrecorded: boolean;
  readonly dryRun: boolean;
  /**
   * Rows this transaction's plan read with nothing prompted or written since;
   * none when an approval prompt separated the plan from this apply.
   */
  readonly preparedInstructionRows: Option.Option<ReturnType<typeof transferredInstructionRows>>;
}) =>
  Effect.gen(function* () {
    if (args.dryRun) return;
    const path = yield* Path.Path;
    const settingsPath = path.join(args.workspaceRoot, SETTINGS_FILENAME);
    const lockfilePath = path.join(args.workspaceRoot, LOCK_FILENAME);
    // Rows are read before any write, so a newer lockfile refuses here.
    const rows = !args.syncInstructions
      ? recordedProjectionRows(undefined, "instructions")
      : Option.isSome(args.preparedInstructionRows)
        ? args.preparedInstructionRows.value
        : instructionRowsOf((yield* readRecordedInstructions).instructions);
    yield* writeSettingsAtPath(settingsPath, args.settings);
    const lockfileExists = yield* fileExists(lockfilePath);
    if (!lockfileExists) {
      yield* protectWorkspacePath(lockfilePath);
      yield* writeLockfileAtPath(lockfilePath, {
        lockfileVersion: LOCKFILE_VERSION,
        skills: {},
      });
    }
    if (yield* isGitManaged(args.workspaceRoot))
      yield* ensureWorkspaceTransientIgnores(args.workspaceRoot);
    if (!args.syncInstructions) return;
    yield* writeSourceFileIfMissing({
      workspaceRoot: args.workspaceRoot,
      fileName: args.sourceFileName,
      content: args.sourceContent,
      dryRun: args.dryRun,
    });
    // Approval covers only the file that supplied the new canonical source.
    // Recheck both files immediately before replacing that regular file.
    const seededAlias =
      Option.isSome(args.sourceSeed) && args.sourceSeed.value.fileName !== args.sourceFileName
        ? args.sourceSeed.value
        : undefined;
    const aliasPath =
      seededAlias === undefined ? undefined : path.join(args.workspaceRoot, seededAlias.fileName);
    const replacesAlias =
      seededAlias !== undefined &&
      (args.settings.agents ?? []).some((id) => {
        const resolution = resolveInstructionTarget({
          instructions: AGENT_DESCRIPTORS[id].instructions,
          sourceFileName: args.sourceFileName,
          symlinkSupported: true,
        });
        return resolution.action === "write" && resolution.relativeTarget === seededAlias.fileName;
      });
    if (replacesAlias && aliasPath !== undefined) {
      const fs = yield* FileSystem.FileSystem;
      const safe = yield* Effect.gen(function* () {
        const entry = yield* resolveNativeEntry(aliasPath);
        const original = yield* fs.readFile(aliasPath);
        const canonical = yield* fs.readFile(path.join(args.workspaceRoot, args.sourceFileName));
        const expected = Option.map(args.sourceContent, (content) =>
          new TextEncoder().encode(content),
        );
        return (
          entry.kind === "file" &&
          Option.isSome(expected) &&
          original.length === canonical.length &&
          original.every((byte, index) => canonical[index] === byte) &&
          expected.value.length === original.length &&
          original.every((byte, index) => expected.value[index] === byte)
        );
      }).pipe(
        Effect.mapError((cause) =>
          configurationRefused({
            category: "conflict",
            detail: "Could not verify the instruction source before migration",
            cause,
          }),
        ),
      );
      if (!safe)
        return yield* configurationRefused({
          category: "conflict",
          detail: "Instruction content changed after planning. Preview initialization again",
        });
      yield* protectWorkspacePath(aliasPath);
      yield* fs.remove(aliasPath).pipe(
        Effect.mapError((cause) =>
          configurationRefused({
            category: "internal",
            detail: "Could not replace the seeded instruction file",
            cause,
          }),
        ),
      );
      yield* recordFootprint({ path: aliasPath, change: "removed" });
    }
    const config = {
      fileName: args.sourceFileName,
      gitignoreAliases: DEFAULT_INSTRUCTIONS_GITIGNORE,
    };
    const snapshot = yield* workspaceQuery(
      observeInstructionProjection({
        workspaceRoot: args.workspaceRoot,
        scope: "project",
        configuredAgents: args.settings.agents ?? [],
        config,
        rows,
        replaceUnrecorded: args.replaceUnrecorded,
      }).pipe(Effect.withSpan("Setup.admitInstructionProjection")),
    );
    const applied = yield* applyInstructionProjection({
      workspaceRoot: args.workspaceRoot,
      config,
      snapshot,
      dryRun: false,
    });
    if (applied.rowChanges.length > 0) {
      const base = (yield* readLockfileAtPath(lockfilePath)) ?? {
        lockfileVersion: LOCKFILE_VERSION,
        skills: {},
      };
      const { projections: _recorded, ...rest } = base;
      const projections = stageProjectionChanges(base.projections, applied.rowChanges);
      yield* commitLockfileSnapshotUpdateAtPath(
        lockfilePath,
        base,
        projections === undefined ? rest : { ...rest, projections },
      );
    }
    if (replacesAlias && aliasPath !== undefined)
      yield* recordFootprint({ path: aliasPath, change: "modified" });
  });

/** Skill planning and output diagnostics inspect the same selected native entries before consent. */
const planSetupSkillOutputs = (
  root: string,
  scope: "project" | "user",
  agentIds: ReadonlyArray<string>,
  installing: boolean,
) =>
  workspaceQuery(
    Effect.gen(function* () {
      const targets = yield* setupSkillTargets(root, scope, agentIds);
      const plan = installing ? yield* setupSkillPlanRows(root, scope, targets) : undefined;
      const outputConcerns = yield* observeSetupOutputConcerns(
        root,
        scope,
        agentIds,
        targets,
        plan?.entries,
      );
      return {
        skillPlanRows: plan?.rows ?? [],
        plannedSkillEntries: plan?.entries,
        outputConcerns,
      };
    }),
  );

/** Only standalone setup plans installation of the bundled skill. */
type BootstrapOptions = WorkspaceStateOptions & { readonly installingBundledSkill: boolean };

/**
 * Initialize project workspace by detecting and selecting agents.
 *
 * @param localDir - Path to local .axm directory
 * @param options - workspace-state options
 * @returns Effect yielding selected agent IDs
 */
const configureProjectWorkspace = (args: {
  readonly localDir: string;
  readonly options: BootstrapOptions;
  readonly existingSettings: Settings;
  /**
   * A workspace that exists keeps the membership and extensions it declares:
   * setup settles only the instruction choice it has not made yet.
   */
  readonly completing?: boolean;
}) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const workspaceRoot = yield* resolveNativeReferent(path.dirname(args.localDir));
    const nonInteractive = args.options.nonInteractive === true;
    const completing = args.completing === true;
    const selection: SetupAgentSelection = completing
      ? {
          selectedAgents: (args.existingSettings.agents ?? []).flatMap((id) =>
            isKnownConfigurableAgentId(id) ? [AGENT_DESCRIPTORS[id]] : [],
          ),
          candidates: [],
        }
      : yield* selectSetupAgents({
          options: args.options,
          existingSettings: args.existingSettings,
          workspaceRoot,
        });
    const selectedAgents = selection.selectedAgents;
    const agentIds = configuredAgentIds(selectedAgents);
    // `--yes` approves the plan; only the operator's own override replaces an
    // instruction alias AXM has no record of writing.
    const replaceUnrecorded = (yield* ProjectionOutputPosture).replaceUnrecorded === true;
    const gitManaged = yield* isGitManaged(workspaceRoot);
    const { instructionSetup, sourceContent, sourceSeed, instructionPlan } =
      yield* resolveInstructionSetup(
        {
          selectedAgents,
          options: args.options,
          existingSettings: args.existingSettings,
          workspaceRoot,
        },
        (instructionSetup, symlinkSupported) =>
          Effect.gen(function* () {
            const sourceContent = sourceContentForApply({
              selectedFileName: instructionSetup.fileName,
              choices: instructionSetup.choices,
            });
            const sourceSeed = Option.isSome(sourceContent)
              ? richestExistingInstructionFile(instructionSetup.choices)
              : Option.none<SetupInstructionSourceChoice>();
            const sourceWillBeCreated = Option.isSome(sourceContent);
            // Declining instruction sync leaves every instruction file alone, so the
            // plan has nothing to say about them.
            const instructionPlan = instructionSetup.enabled
              ? Option.some(
                  yield* workspaceQuery(
                    instructionPlanRows({
                      ...(symlinkSupported === undefined ? {} : { symlinkSupported }),
                      workspaceRoot,
                      selectedAgents,
                      sourceFileName: instructionSetup.fileName,
                      sourceWillBeCreated,
                      sourceSeed,
                      replaceUnrecorded,
                      sourcePresence: instructionSetup.sourcePresence,
                    }),
                  ),
                )
              : Option.none<Effect.Success<ReturnType<typeof instructionPlanRows>>>();
            return { instructionSetup, sourceContent, sourceSeed, instructionPlan };
          }),
      );
    const settings: Settings = {
      ...args.existingSettings,
      ...(completing
        ? {}
        : { agents: agentIds, skills: args.existingSettings.skills ?? DEFAULT_SETUP_SKILLS }),
      instructionFiles: instructionSetup.enabled
        ? {
            fileName: instructionSetup.fileName,
          }
        : false,
    };
    const planRows = Option.match(instructionPlan, {
      onNone: () => [],
      onSome: ({ rows }) => rows,
    });
    const { skillPlanRows, plannedSkillEntries, outputConcerns } = yield* planSetupSkillOutputs(
      workspaceRoot,
      "project",
      agentIds,
      !completing && args.options.installingBundledSkill,
    );
    const interaction = yield* Effect.serviceOption(WorkspaceInitializationInteraction);
    const plan: ReadonlyArray<SetupPlanRow> = [
      {
        target: SETTINGS_FILENAME,
        action: completing ? "update" : "create",
        detail: {
          _tag: "settings",
          agentIds,
          instructionFiles: instructionSetup.enabled
            ? { fileName: instructionSetup.fileName }
            : false,
        },
      },
      ...(completing
        ? []
        : [
            {
              target: LOCK_FILENAME,
              action: (
                Option.isSome(instructionPlan)
                  ? instructionPlan.value.lockfileExists
                  : yield* fileExists(path.join(workspaceRoot, LOCK_FILENAME))
              )
                ? "update"
                : "create",
              detail: { _tag: "acceptedResolution" },
            } satisfies SetupPlanRow,
            ...skillPlanRows,
          ]),
      ...(gitManaged
        ? [
            {
              target: ".gitignore",
              action: (yield* fileExists(path.join(workspaceRoot, ".gitignore")))
                ? "update"
                : "create",
              detail: { _tag: "gitignore" },
            } satisfies SetupPlanRow,
          ]
        : []),
      ...planRows,
      ...outputConcerns.map((concern): SetupPlanRow => ({
        target: concern.path,
        action: "warning",
        detail: { _tag: "nativeOutputConcern", concern },
      })),
    ];
    const presented =
      Option.isSome(interaction) && (!nonInteractive || args.options.preview === true);
    if (presented) yield* interaction.value.presentSetupPlan(plan);
    // Any external interaction retires the lockfile observation from planning.
    const unattended = args.options.yes === true || nonInteractive || Option.isNone(interaction);
    const confirmed =
      args.options.preview === true || unattended
        ? true
        : yield* interaction.value.confirmSetupPlan(completing ? "instructions" : agentIds.length);
    if (!confirmed) {
      return {
        settings: args.existingSettings,
        agentCandidates: selection.candidates,
        plan,
        outputConcerns,
        confirmed: false,
      };
    }
    yield* applyProjectSetup({
      localDir: args.localDir,
      workspaceRoot,
      settings,
      sourceFileName: instructionSetup.fileName,
      sourceContent,
      sourceSeed,
      syncInstructions: instructionSetup.enabled,
      replaceUnrecorded,
      dryRun: args.options.preview ?? false,
      preparedInstructionRows:
        unattended && !presented && args.options.preview !== true
          ? Option.map(instructionPlan, ({ recordedInstructions }) =>
              transferredInstructionRows(recordedInstructions),
            )
          : Option.none(),
    });
    return {
      settings,
      agentCandidates: selection.candidates,
      plan,
      outputConcerns,
      plannedSkillEntries,
      confirmed: true,
    };
  });

const initializeProjectWorkspace = (localDir: string, options: BootstrapOptions) =>
  configureProjectWorkspace({
    localDir,
    options,
    existingSettings: createDefaultSettings(),
  });

const initializeUserWorkspace = (workspaceRoot: string, options: BootstrapOptions) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const selection = yield* selectSetupAgents({
      options,
      existingSettings: createDefaultSettings(),
      workspaceRoot: options.projectRoot,
    });
    const selectedAgents = selection.selectedAgents;
    const agentIds = configuredAgentIds(selectedAgents);
    const settings: Settings = {
      agents: agentIds,
      skills: DEFAULT_SETUP_SKILLS,
    };
    const nativeRoot = yield* resolveNativeReferent(yield* resolveUserHome());
    const settingsRoot = yield* resolveNativeReferent(workspaceRoot);
    const { skillPlanRows, plannedSkillEntries, outputConcerns } = yield* planSetupSkillOutputs(
      nativeRoot,
      "user",
      agentIds,
      options.installingBundledSkill,
    );
    const nonInteractive = options.nonInteractive === true;
    const interaction = yield* Effect.serviceOption(WorkspaceInitializationInteraction);
    const plan: ReadonlyArray<SetupPlanRow> = [
      {
        target: path.relative(nativeRoot, path.join(settingsRoot, SETTINGS_FILENAME)),
        action: "create",
        detail: { _tag: "settings", agentIds },
      },
      {
        target: path.relative(nativeRoot, path.join(settingsRoot, LOCKFILE_NAME)),
        action: "create",
        detail: { _tag: "acceptedResolution" },
      },
      ...skillPlanRows,
      ...outputConcerns.map((concern): SetupPlanRow => ({
        target: concern.path,
        action: "warning",
        detail: { _tag: "nativeOutputConcern", concern },
      })),
    ];
    if (Option.isSome(interaction) && (!nonInteractive || options.preview === true))
      yield* interaction.value.presentSetupPlan(plan);
    const confirmed =
      options.preview === true ||
      options.yes === true ||
      nonInteractive ||
      Option.isNone(interaction)
        ? true
        : yield* interaction.value.confirmSetupPlan(agentIds.length);
    if (!confirmed) {
      return {
        settings: createDefaultSettings(),
        plan,
        agentCandidates: selection.candidates,
        outputConcerns,
        confirmed: false,
      };
    }
    if (options.preview !== true) {
      const settingsPath = path.join(workspaceRoot, SETTINGS_FILENAME);
      const lockPath = path.join(workspaceRoot, LOCKFILE_NAME);
      yield* protectWorkspacePath(lockPath);
      yield* writeSettingsAtPath(settingsPath, settings);
      yield* writeLockfileAtPath(lockPath, { lockfileVersion: LOCKFILE_VERSION, skills: {} });
    }
    return {
      settings,
      agentCandidates: selection.candidates,
      plan,
      outputConcerns,
      plannedSkillEntries,
      confirmed: true,
    };
  });

interface WorkspaceInitializationState {
  readonly settings: Settings;
  readonly initialized: boolean;
  readonly wouldInitialize: boolean;
  /**
   * The run settled the instruction choice of a workspace that already
   * existed, or under a preview would settle it.
   */
  readonly completed: boolean;
  readonly cancelled: boolean;
  readonly agentCandidates: ReadonlyArray<SetupAgentCandidate>;
  readonly plan: ReadonlyArray<SetupPlanRow>;
  readonly outputConcerns: ReadonlyArray<NativeOutputConcern>;
  /** A preview only: the bundled-skill entries its planning resolved. */
  readonly plannedSkillEntries?: PlannedSkillEntries;
}

const workspaceInitializationState = (
  settings: Settings,
  initialized: boolean,
  wouldInitialize: boolean,
  agentCandidates: ReadonlyArray<SetupAgentCandidate> = [],
  cancelled = false,
  plan: ReadonlyArray<SetupPlanRow> = [],
  completed = false,
  outputConcerns: ReadonlyArray<NativeOutputConcern> = [],
  plannedSkillEntries?: PlannedSkillEntries,
): WorkspaceInitializationState => ({
  settings,
  initialized,
  wouldInitialize,
  completed,
  cancelled,
  agentCandidates,
  plan,
  outputConcerns,
  ...(plannedSkillEntries === undefined ? {} : { plannedSkillEntries }),
});

/** Only an existing project can complete its previously undecided instruction choice. */
export const completesInstructionChoice = (
  settings: Settings,
  options: WorkspaceStateOptions,
): boolean =>
  options.scope === "project" &&
  settings.instructionFiles === undefined &&
  (options.nonInteractive !== true || options.yes === true || options.preview === true);

/** Initialize from the selected workspace document obtained at this execution boundary. */
export const bootstrapWorkspace = (options: BootstrapOptions, existing: Option.Option<Settings>) =>
  Effect.gen(function* () {
    const location: LocatedWorkspace = yield* locateWorkspace(options.scope, options.projectRoot);
    if (Option.isSome(existing)) {
      if (!completesInstructionChoice(existing.value, options))
        return { ...workspaceInitializationState(existing.value, false, false), location };
      const completion = yield* configureProjectWorkspace({
        localDir: location.path,
        options,
        existingSettings: existing.value,
        completing: true,
      });
      return {
        ...workspaceInitializationState(
          completion.settings,
          false,
          completion.confirmed && options.preview === true,
          [],
          !completion.confirmed,
          completion.confirmed ? completion.plan : [],
          completion.confirmed && options.preview !== true,
          completion.outputConcerns,
        ),
        location,
      };
    }
    const initialization = yield* options.scope === "user"
      ? initializeUserWorkspace(location.workspaceRoot, options)
      : initializeProjectWorkspace(location.path, options);
    if (!initialization.confirmed)
      return {
        ...workspaceInitializationState(
          initialization.settings,
          false,
          false,
          initialization.agentCandidates,
          true,
        ),
        location,
      };
    return {
      ...workspaceInitializationState(
        initialization.settings,
        options.preview !== true,
        options.preview === true,
        initialization.agentCandidates,
        false,
        initialization.plan,
        false,
        initialization.outputConcerns,
        options.preview === true ? initialization.plannedSkillEntries : undefined,
      ),
      location,
    };
  });
