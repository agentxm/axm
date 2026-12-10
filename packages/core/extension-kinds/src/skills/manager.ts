import { nativeAuthorityRoots } from "@agentxm/workspace-kernel/locations";
import {
  type SkillManagerService,
  type SkillMaterializationFacts,
  SkillManager,
  acceptedResolutionFor,
  InstallStateMissing,
  makeBaseManagerMembers,
  listMaterializableFromAccepted,
  listMaterializableFromDisk,
  groupInstallTargetsByDirectory,
} from "@agentxm/workspace-kernel/materialization";

/**
 * Skill extension manager service.
 *
 * Implements Skill materialization with native/non-native
 * branching in materializeInstall and agent symlink creation for all
 * configured agents.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as FileSystem from "effect/FileSystem";
import { fromFileLocation } from "@agentxm/host-primitives";
import * as Path from "effect/Path";
import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import {
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  workspaceReadPhaseFor,
  WorkspaceOperations,
  WorkspaceRecords,
  enabledConfiguredEntries,
  sanitizeName,
  readSkillDirectoryName,
  skillDirectoryNameFromRead,
  computePackageContentHash,
  observePackageContentHash,
  configuredRowsByName,
  acceptedCanonicalOwnership,
} from "@agentxm/workspace-kernel/workspace-state";

import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { makeWorkspaceRelativeSourcePath } from "@agentxm/extension-model/unstable/path-types";
import { SkillDefinitionInvalid } from "./errors.js";
import {
  CodingAgentRepository,
  applyProjectionPlans,
  applyProjectionPlansWithResults,
  nativeArtifactLocationOutcomes,
  retiredNativeArtifactLocationOutcomes,
  planSingletonProjection,
  observeSkillAgentOutputs,
  skillOutputSources,
} from "@agentxm/workspace-kernel/projection";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import {
  ensureSkillAgentArtifact,
  skillPlacementSource,
  materializeSkillCanonical,
  materializeSkillCanonicalReadingSkillMd,
  removeSkillAgentArtifact,
  removeSkillAgentArtifactForSources,
} from "./materialization.js";
import { retireCanonicalDirectory } from "@agentxm/workspace-kernel/acquisition";

// -----------------------------------------------------------------------------
// Live Layer
// -----------------------------------------------------------------------------

export const SkillManagerLive = Layer.effect(
  SkillManager,
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const reads = yield* WorkspaceOperations;
    const lockfile = yield* LockfileReader;
    const records = yield* WorkspaceRecords;
    const currentLayout = () => Ref.getUnsafe(location.layout);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const agentRepo = yield* CodingAgentRepository;
    const baseDir = location.baseDir;
    const nativeRoots = nativeAuthorityRoots(
      path,
      { workspaceRoot: baseDir, scope: location.scope },
      location.nativeDirectoryInputs,
    );

    const materializedSourceHash = (
      ref: SkillExtensionRef,
      sourcePath: string,
      publishedFiles?: ReadonlyMap<string, Uint8Array>,
    ) => {
      if (ref.refType === "workspace") return Effect.succeed(ref.sourceHash);
      const root = ref.refType === "registry" ? path.dirname(sourcePath) : sourcePath;
      return publishedFiles === undefined
        ? observePackageContentHash(root)
        : computePackageContentHash(root, { regularFiles: publishedFiles });
    };

    const materializeInstall: SkillManagerService["materializeInstall"] = Effect.fn(
      "SkillManager.materializeInstall",
    )(function* ({ ref, force, nativeInsertionEligible, nativeInsertionEligiblePaths }) {
      const packageName = sanitizeName(ref.skill.name);

      const { lockedEntry, previousCanonicalSkillSrcPaths } = yield* reads.prepare(
        "documents",
        Effect.gen(function* () {
          const lockedEntry = yield* lockfile.entry("skill", ref.skill.name);
          const previousCanonicalSkillSrcPaths = skillOutputSources({
            path,
            layout: currentLayout(),
            name: ref.skill.name,
            accepted: Option.getOrUndefined(lockedEntry),
            configured: (yield* settings
              .entries("skill")
              .pipe(Effect.withSpan("axm.skill.select-placement-sources")))[ref.skill.name],
          });
          return { lockedEntry, previousCanonicalSkillSrcPaths };
        }),
      );

      const { materialized, skillMd } = yield* materializeSkillCanonicalReadingSkillMd({
        ref,
        sanitizedName: packageName,
        baseDir,
        layout: currentLayout(),
        reuse: {
          force: force === true,
          accepted: lockedEntry,
          nativeInsertionEligible: nativeInsertionEligible === true,
        },
      });
      const skillSrcPath = materialized.skillSrcPath;
      // The compatibility check just read this SKILL.md and nothing has been
      // written since; any other content root is read here.
      const sanitized = yield* (
        Option.isSome(skillMd) && skillMd.value.path === path.join(skillSrcPath, "SKILL.md")
          ? skillDirectoryNameFromRead(skillMd.value.outcome, ref.skill.name)
          : readSkillDirectoryName(skillSrcPath, ref.skill.name)
      ).pipe(
        Effect.mapError(
          (cause) => new SkillDefinitionInvalid({ detail: "Cannot read skill identity", cause }),
        ),
      );

      const { configuredAgents, authoredSkills } = yield* reads.prepare(
        "documents",
        Effect.gen(function* () {
          const configuredAgents = yield* agentRepo
            .getMaterializationAgents()
            .pipe(Effect.provideService(SettingsReader, settings));
          const entries = yield* settings.entries("skill");
          return { configuredAgents, authoredSkills: { layout: currentLayout(), entries } };
        }),
      );
      const resolved = yield* Effect.forEach(
        configuredAgents,
        (agent) =>
          agent
            .resolveEffectiveSkillsDir({ workspaceRoot: baseDir, scope: location.scope })
            .pipe(Effect.map((outcome) => ({ agent, outcome }))),
        // eslint-disable-next-line axm-policy/no-unbounded-io -- configured agents are a subset of the fixed agent catalog
        { concurrency: "unbounded" },
      );

      const misconfigured = Array.filter(
        resolved,
        ({ outcome }) => outcome._tag === "misconfigured",
      );
      if (misconfigured.length > 0) {
        return yield* new SkillDefinitionInvalid({
          detail: "One or more configured agents have invalid skills directory settings",
        });
      }

      const installTargets: Array<{
        readonly agentId: ConfigurableAgentId;
        readonly dir: string;
      }> = [];
      for (const { agent, outcome } of resolved) {
        if (outcome._tag === "supported") {
          installTargets.push({ agentId: agent.id, dir: path.normalize(outcome.dir) });
        }
      }
      const locations = yield* groupInstallTargetsByDirectory(
        installTargets.map(({ agentId, dir }) => ({ agentId, targetDir: dir })),
        baseDir,
      ).pipe(
        Effect.mapError(
          (cause) =>
            new SkillDefinitionInvalid({
              detail: "Cannot resolve physical Skill locations",
              cause,
            }),
        ),
      );

      const placementSource = yield* skillPlacementSource(
        skillSrcPath,
        locations.length,
        nativeRoots,
      );
      const changes = yield* applyProjectionPlansWithResults(
        locations.map((location) => {
          const targetFile = path.join(location.targetDir, sanitized);
          return planSingletonProjection({
            unitId: "skill:agent-skill-directory",
            targetFile,
            contributor: ref,
            adapter: {
              observe: () =>
                Effect.succeed({
                  unitId: "skill:agent-skill-directory",
                  path: path.relative(baseDir, targetFile),
                  present: false,
                  current: false,
                  expectedContributors: [ref.skill.name],
                  observedContributors: [],
                }),
              apply: () =>
                ensureSkillAgentArtifact({
                  nativeRoots,
                  nativeInsertionEligible:
                    nativeInsertionEligible === true ||
                    nativeInsertionEligiblePaths?.has(location.targetDir) === true,
                  ...placementSource,
                  requiresPackageContext:
                    "distribution" in ref &&
                    ref.distribution !== undefined &&
                    ref.distribution.componentPath !== ".",
                  previousCanonicalSkillSrcPaths,
                  targetDir: location.targetDir,
                  sanitizedName: sanitized,
                  baseDir,
                }).pipe(
                  Effect.withSpan("axm.publish.skill-artifact", {
                    attributes: {
                      "axm.projection.name": sanitized,
                      "axm.projection.directory": path.relative(baseDir, location.targetDir),
                    },
                  }),
                ),
            },
          });
        }),
      );
      // A new version can rename the skill while retaining package identity.
      // Retire only native entries whose direct source or copy receipt proves
      // ownership by this package, including its previously accepted source.
      const sourcePaths = [...new Set([...previousCanonicalSkillSrcPaths, skillSrcPath])];
      const unchangedPlacements = changes.every((change) => change === "unchanged");
      const inventory = yield* observeSkillAgentOutputs({
        ownedCandidatesOnly: true,
        ...(ref.refType === "workspace" || unchangedPlacements
          ? {}
          : { captureBodyOf: skillSrcPath }),
        workspaceRoot: baseDir,
        scope: location.scope,
        desiredAgentIds: new Set(configuredAgents.map((agent) => agent.id)),
        expectedSkills: new Set([ref.skill.name]),
        ...(unchangedPlacements
          ? {
              namedSource: {
                source: skillSrcPath,
                packageName: ref.skill.name,
                nativeName: sanitized,
              },
            }
          : {}),
        expectedSkillSources: { [ref.skill.name]: sourcePaths },
        authoredSkills,
        retainSkillLocations: true,
      }).pipe(Effect.provideService(CodingAgentRepository, agentRepo));
      const obsolete = inventory.outputs.filter(
        (output) =>
          output.extensionType === "skill" &&
          output.ownership === "owned" &&
          !output.desired &&
          output.extensionName === ref.skill.name &&
          output.entryName !== sanitized,
      );
      const previousLocations = yield* nativeArtifactLocationOutcomes({
        workspaceRoot: baseDir,
        scope: location.scope,
        agents: yield* agentRepo.all,
        configuredAgentIds: new Set(configuredAgents.map((agent) => agent.id)),
        sharedSkillPolicy: true,
        // Only pure filtering separates the inventory from this classification;
        // the removals below still admit and prove each entry afresh.
        ...(inventory.skillLocations === undefined
          ? {}
          : { locationSet: inventory.skillLocations }),
        targets: obsolete.map((output) => ({
          path: output.path,
          kind: "skill" as const,
          state: "unchanged" as const,
          // The inventory just proved this copy from its receipt; only the
          // presence crosses, and the removal still reads the receipt itself.
          ...(output.proof === "copied-directory-receipt"
            ? { copyReceipt: { directory: output.path, present: true } }
            : {}),
        })),
      }).pipe(
        Effect.mapError(
          (cause) =>
            new SkillDefinitionInvalid({
              detail: "Cannot observe previous Skill locations",
              cause,
            }),
        ),
      );
      for (const output of obsolete) {
        yield* removeSkillAgentArtifactForSources({
          targetDir: path.dirname(output.path),
          sanitizedName: output.entryName,
          canonicalSkillSrcPaths: sourcePaths,
          baseDir,
          nativeRoots,
        });
      }
      const retiredLocations = yield* retiredNativeArtifactLocationOutcomes(previousLocations).pipe(
        Effect.mapError(
          (cause) =>
            new SkillDefinitionInvalid({
              detail: "Cannot verify previous Skill locations were retired",
              cause,
            }),
        ),
      );
      // A withdrawal between the inventory and the hash ends the ownership read.
      const regularFiles = unchangedPlacements
        ? materialized.publishedFiles
        : inventory.sourceBody === undefined
          ? undefined
          : new Map([
              [ref.refType === "registry" ? "src/SKILL.md" : "SKILL.md", inventory.sourceBody],
            ]);
      const inspectContent = materializedSourceHash(
        ref,
        skillSrcPath,
        obsolete.length === 0 ? regularFiles : undefined,
      );
      const sourceHash = yield* unchangedPlacements || ref.refType === "workspace"
        ? inspectContent
        : inspectContent.pipe(
            Effect.withSpan("axm.publish.skill-post-placement-source", {
              attributes: { "axm.projection.skill": ref.skill.name },
            }),
          );
      if (ref.refType !== "workspace" && materialized.treeIntegrity === undefined) {
        return yield* new InstallStateMissing({ type: "skill", name: ref.skill.name });
      }
      return {
        skillSrcPath,
        sourceHash: Option.some(sourceHash),
        treeIntegrity: Option.fromUndefinedOr(
          ref.refType === "workspace" ? undefined : materialized.treeIntegrity,
        ),
        observation: {
          nativeLocations: [
            ...retiredLocations,
            ...(yield* nativeArtifactLocationOutcomes({
              workspaceRoot: baseDir,
              scope: location.scope,
              agents: yield* agentRepo.all,
              configuredAgentIds: new Set(configuredAgents.map((agent) => agent.id)),
              sharedSkillPolicy: true,
              ...(obsolete.length === 0 && inventory.skillLocations !== undefined
                ? { locationSet: inventory.skillLocations }
                : {}),
              targets: locations.map((target, index) => ({
                path: path.join(target.targetDir, sanitized),
                kind: "skill",
                sourcePath: skillSrcPath,
                state: changes[index] ?? "unverified",
              })),
            }).pipe(
              Effect.mapError(
                (cause) =>
                  new SkillDefinitionInvalid({
                    detail: "Cannot observe native Skill locations",
                    cause,
                  }),
              ),
            )),
          ],
          agents: Array.dedupe(installTargets.map((target) => target.agentId)),
          targets: locations.map((location) => {
            const agentIds = location.agentIds;
            return {
              path: path.relative(baseDir, path.join(location.targetDir, sanitized)),
              ...(agentIds.length === 0 ? {} : { agentIds }),
            };
          }),
        },
      } satisfies SkillMaterializationFacts;
    });

    const prepareRemoval = (retainCanonical: boolean) =>
      Effect.fn("SkillManager.prepareRemoval")(function* ({
        target,
        canonical: admitted,
      }: Parameters<NonNullable<SkillManagerService["prepareUninstall"]>>[0]) {
        const layout = currentLayout();
        const canonical =
          admitted ?? (yield* acceptedCanonicalOwnership({ type: "skill", name: target.name }));
        const configuredAgentIds = new Set(yield* settings.configuredAgents);
        const entries = yield* settings.entries("skill");
        const canonicalRoot = Option.isSome(canonical) ? canonical.value.path : undefined;
        const portable =
          Option.isSome(canonical) &&
          canonical.value.accepted !== undefined &&
          (canonical.value.accepted.source.type === "http"
            ? canonical.value.accepted.source.portable
            : canonical.value.accepted.identity.owner === undefined);
        const distribution =
          Option.isSome(canonical) &&
          canonical.value.accepted !== undefined &&
          "distribution" in canonical.value.accepted.source
            ? canonical.value.accepted.source.distribution
            : undefined;
        const canonicalSkillSrcPath =
          canonicalRoot === undefined
            ? undefined
            : portable
              ? path.join(canonicalRoot, distribution?.componentPath ?? ".")
              : path.join(canonicalRoot, "src");
        const inventory = yield* observeSkillAgentOutputs({
          ownedCandidatesOnly: true,
          workspaceRoot: baseDir,
          scope: location.scope,
          desiredAgentIds: configuredAgentIds,
          expectedSkills: new Set<string>(),
          expectedSkillSources:
            canonicalSkillSrcPath === undefined ? {} : { [target.name]: [canonicalSkillSrcPath] },
          authoredSkills: { layout, entries },
          retainSkillLocations: true,
        }).pipe(Effect.provideService(CodingAgentRepository, agentRepo));
        const ownedOutputs = inventory.outputs.filter(
          (output) =>
            output.extensionType === "skill" &&
            (output.extensionName ?? output.entryName) === target.name &&
            output.ownership === "owned",
        );
        const nativeBefore = yield* nativeArtifactLocationOutcomes({
          workspaceRoot: baseDir,
          scope: location.scope,
          agents: yield* agentRepo.all,
          configuredAgentIds,
          sharedSkillPolicy: true,
          // Only reads separate the inventory from this classification; the
          // removal below still admits and proves each link afresh.
          ...(inventory.skillLocations === undefined
            ? {}
            : { locationSet: inventory.skillLocations }),
          targets: ownedOutputs.map((output) => ({
            path: output.path,
            kind: "skill",
            state: "unchanged",
            ...(canonicalSkillSrcPath === undefined ? {} : { sourcePath: canonicalSkillSrcPath }),
            // The inventory just proved this copy from its receipt; only the
            // presence crosses, and the removal still reads the receipt itself.
            ...(output.proof === "copied-directory-receipt"
              ? { copyReceipt: { directory: output.path, present: true } }
              : {}),
          })),
        }).pipe(
          Effect.mapError(
            (cause) =>
              new SkillDefinitionInvalid({
                detail: "Cannot observe native Skill removal targets",
                cause,
              }),
          ),
        );
        return Effect.gen(function* () {
          yield* applyProjectionPlans(
            ownedOutputs.map((output) => {
              const targetFile = output.path;
              return planSingletonProjection({
                unitId: "skill:agent-skill-directory",
                targetFile,
                contributor: target,
                adapter: {
                  observe: () =>
                    Effect.succeed({
                      unitId: "skill:agent-skill-directory",
                      path: path.relative(baseDir, targetFile),
                      present: true,
                      current: false,
                      expectedContributors: [],
                      observedContributors: [target.name],
                    }),
                  apply: () =>
                    removeSkillAgentArtifact({
                      nativeRoots,
                      targetDir: path.dirname(output.path),
                      sanitizedName: output.entryName,
                      ...(canonicalSkillSrcPath === undefined ? {} : { canonicalSkillSrcPath }),
                      baseDir,
                    }),
                },
              });
            }),
          );

          const nativeLocations = yield* retiredNativeArtifactLocationOutcomes(nativeBefore).pipe(
            Effect.mapError(
              (cause) =>
                new SkillDefinitionInvalid({
                  detail: "Cannot observe retired native Skill locations",
                  cause,
                }),
            ),
          );
          if (!retainCanonical) {
            const packageRoot = Option.getOrUndefined(canonical)?.removablePath;
            if (packageRoot !== undefined) yield* retireCanonicalDirectory(packageRoot);
          }
          return {
            sourceHash: Option.none(),
            treeIntegrity: Option.none(),
            observation: {
              nativeLocations,
              agents: [],
              targets: ownedOutputs.map((output) => ({
                path: path.relative(baseDir, output.path),
              })),
            },
          } satisfies SkillMaterializationFacts;
        });
      });
    const prepareUninstall = prepareRemoval(false);
    const runRemoval = (
      prepare: typeof prepareUninstall,
    ): SkillManagerService["materializeUninstall"] =>
      Effect.fn("SkillManager.materializeRemoval")(function* (args) {
        const withdraw = args.prepared ?? (yield* reads.prepare("observations", prepare(args)));
        return yield* withdraw;
      });
    const materializeUninstall = runRemoval(prepareUninstall);
    const materializeDeactivate = runRemoval(prepareRemoval(true));

    return {
      ...makeBaseManagerMembers({
        location,
        type: "skill",
        spanPrefix: "SkillManager",
        records,
        settings,
        refName: (ref) => ref.skill.name,
        materializeInstall,
      }),
      materializeInstall,
      acquireCanonical: ({ ref, force, nativeInsertionEligible }) =>
        Effect.gen(function* () {
          const locked = yield* lockfile.entry("skill", ref.skill.name);
          const materialized = yield* materializeSkillCanonical({
            ref,
            sanitizedName: sanitizeName(ref.skill.name),
            baseDir,
            layout: currentLayout(),
            reuse: {
              force: force === true,
              accepted: locked,
              nativeInsertionEligible: nativeInsertionEligible === true,
            },
          });
          const sourceHash = yield* materializedSourceHash(
            ref,
            materialized.skillSrcPath,
            materialized.publishedFiles,
          );
          return {
            sourceHash: Option.some(sourceHash),
            treeIntegrity: Option.fromUndefinedOr(materialized.treeIntegrity),
            observation: { agents: [], targets: [] },
          };
        }),
      // Bundled skills declare their source through origin, not source.
      getConfiguredSource: Effect.fn("SkillManager.getConfiguredSource")(function* ({ target }) {
        const phase = yield* workspaceReadPhaseFor(location);
        const configured = yield* (phase?.readers.settings ?? settings).entries("skill");
        const entry = configured[target.name];
        if (entry?.origin === "bundled") {
          return Option.some(`bundled:@agentxm/skills/${target.name}`);
        }
        return Option.fromUndefinedOr(entry?.source);
      }),
      listMaterializable: Effect.fn("SkillManager.listMaterializable")(function* () {
        const phase = yield* workspaceReadPhaseFor(location);
        const currentRecords = phase?.records ?? records;
        const configured = yield* currentRecords
          .rows("skill")

          .pipe(Effect.map(configuredRowsByName));
        const configuredEntries = yield* (phase?.readers.settings ?? settings).entries("skill");
        const configuredWithoutBundled = Object.fromEntries(
          Object.entries(configured).filter(
            ([name]) => configuredEntries[name]?.origin !== "bundled",
          ),
        );
        const diskLayout = currentLayout();
        const workspaceRefs = yield* listMaterializableFromDisk({
          type: "skill",
          records: currentRecords,
          configured: configuredWithoutBundled,
          env: {
            fs: phase?.fileSystem ?? fs,
            path,
            scope: location.scope,
            layout: diskLayout,
          },
        });
        // Each authored ref the disk pass resolved, with the settings source it
        // resolved from. Owned by this call; restoration reads it only for the
        // same package resolved with the same inputs.
        const resolvedFromDisk: ReadonlyMap<
          string,
          { readonly ref: SkillExtensionRef; readonly source: string }
        > = new Map(
          workspaceRefs.flatMap(
            (
              ref,
            ): ReadonlyArray<
              readonly [string, { readonly ref: SkillExtensionRef; readonly source: string }]
            > => {
              const source = configuredWithoutBundled[ref.skill.name]?.source;
              return ref.refType === "workspace" && source !== undefined
                ? [[ref.skill.name, { ref, source }]]
                : [];
            },
          ),
        );
        const trustedRefs = yield* listMaterializableFromAccepted({
          type: "skill",
          names: Effect.succeed(
            enabledConfiguredEntries(configured)
              .filter(([name]) => configuredEntries[name]?.origin !== "bundled")
              .map(([name]) => name),
          ),
          preparedWorkspaceRef: (desired, resolution) => {
            const resolved = resolvedFromDisk.get(desired.name);
            return resolved !== undefined &&
              desired.type === "skill" &&
              desired.identity.authority === "workspace" &&
              desired.source === resolved.source &&
              resolution.layout === diskLayout &&
              resolution.scope === location.scope
              ? Option.some(resolved.ref)
              : Option.none();
          },
        });
        const refsByName = new Map(workspaceRefs.map((ref) => [ref.skill.name, ref]));
        for (const ref of trustedRefs) {
          refsByName.set(ref.skill.name, ref);
        }
        return [...refsByName.values()];
      }),
      materializeUninstall,
      prepareUninstall,
      materializeDeactivate,

      acceptedResolution: Effect.fn("SkillManager.acceptedResolution")(function* ({
        ref,
        materialization,
      }: {
        readonly ref: SkillExtensionRef;
        readonly materialization: Option.Option<SkillMaterializationFacts>;
      }) {
        const workspaceRelativeLocalSourcePath =
          ref.refType === "local"
            ? makeWorkspaceRelativeSourcePath(
                path,
                baseDir,
                ref.sourcePath ?? fromFileLocation(ref.location),
              )
            : Option.none();
        return yield* acceptedResolutionFor({
          ref,
          acquired: Option.map(
            Option.flatMap(materialization, (facts) =>
              Option.map(facts.treeIntegrity, (treeIntegrity) => ({ treeIntegrity })),
            ),
            (identity) => ({ ...identity, workspaceRelativeLocalSourcePath }),
          ),
        });
      }),
    } satisfies SkillManagerService;
  }),
);

// -----------------------------------------------------------------------------
// Internal materialization helpers
// -----------------------------------------------------------------------------
