import { isLexicallyWithin } from "@agentxm/host-primitives";
import { packageStagingFileSystem } from "./package-staging.js";
import { RegistryClientFactory } from "@agentxm/registry-client";
import { copyWorkspaceDocument } from "../desired/copy-document.js";
import {
  CurrentContentRequest,
  makeContentEvidence,
  withContentRequest,
  type ContentEvidence,
  type ContentReadPolicy,
} from "./verified-file-reads.js";
import { initializedDocuments, type InitializedDocuments } from "./initialized-documents.js";
import { workspaceDirectoryNames } from "./directory-reader.js";
import { makeObservationReadView } from "./observation-read-view.js";
import {
  CanonicalNativePath,
  CurrentDirectoryFacts,
  withWorkspaceDirectoryReads,
} from "../../locations/index.js";
/** Explicitly bounded read views. A view ends before any workspace mutation. */

import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type * as Schema from "effect/Schema";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Semaphore from "effect/Semaphore";
import * as Scope from "effect/Scope";
import { LOCKFILE_VERSION, type Lockfile } from "../desired/lockfile/schema.js";
import { createDefaultSettings } from "../desired/settings/settings.js";
import { freezeWorkspaceValue } from "../desired/freeze-value.js";
import { ExtensionPaths, makeExtensionPaths } from "./extension-paths-service.js";
import {
  WorkspaceDocuments,
  pendingAcceptedResolutions,
  type WorkspaceDocumentsService,
} from "./documents.js";
import {
  CurrentWorkspaceReadPhase,
  type WorkspaceReadPhaseEnd,
  type WorkspaceReadPhaseState,
  type WorkspaceReadSegments,
  type PreparedReadSegment,
} from "./read-phase.js";
import {
  WorkspaceReads,
  WorkspaceOperations,
  independentWorkspaceReads,
  withPreparationResources,
  type WorkspaceReadMode,
} from "./workspace-operations.js";
import {
  CurrentContentSyntax,
  FrontmatterParseFailure,
  type FrontmatterYaml,
} from "@agentxm/extension-content";
import {
  CurrentObservationScope,
  LiveWorkspaceValues,
  makeReadCellTable,
  makeWorkspaceObservation,
  makeWorkspaceValueObservation,
} from "../../operations/index.js";
import { CurrentWorkspaceReadPhaseInvalidation } from "./read-phase-lifetime.js";
import { DesiredStateReader, makeDesiredStateReader } from "./desired-state-reader.js";
import { WorkspaceLocation } from "./location.js";
import { LockfileReader, makeLockfileReader } from "./lockfile-reader.js";
import { SettingsReader, makeSettingsReader } from "./settings-reader.js";
import { PackManifests } from "./pack-manifests.js";
import { observeInstallRoot } from "./install-root.js";
import { readModelFor, freshStateLoadersFor } from "./state-cells.js";
import { WorkspaceRecords, makeWorkspaceRecords } from "./workspace-records.js";

// Each phase owns its grammar table. A fresh reader can also reuse the last
// successful parse of exactly the text it independently selected.
const contentGrammar = <A, E = never>() => {
  const phase = makeWorkspaceObservation<A, E>("documents");
  const latest = makeWorkspaceValueObservation<A, E>("selected-content");
  return (text: string, parse: Effect.Effect<A, E>, source?: string) =>
    latest(text, phase(text, parse), source);
};
const manifestJson = contentGrammar<unknown, Schema.SchemaError>();
const frontmatterYaml = contentGrammar<FrontmatterYaml>();
const observeFrontmatterYaml: Context.Service.Shape<
  typeof CurrentContentSyntax
>["frontmatterYaml"] = (raw, parse, source) =>
  frontmatterYaml(raw, parse, source).pipe(
    Effect.map((parsed): FrontmatterYaml =>
      parsed.ok
        ? { ok: true, value: structuredClone(parsed.value) }
        : { ...parsed, diagnostic: new FrontmatterParseFailure(parsed.diagnostic) },
    ),
  );

const contentSyntax: Context.Service.Shape<typeof CurrentContentSyntax> = {
  manifestJson: (text, parse, source) =>
    manifestJson(text, parse, source).pipe(Effect.map((raw) => structuredClone(raw))),
  frontmatterYaml: observeFrontmatterYaml,
};

type ReadServices =
  | SettingsReader
  | LockfileReader
  | DesiredStateReader
  | WorkspaceRecords
  | ExtensionPaths
  | FileSystem.FileSystem;

interface ReadSource {
  readonly initialized?: InitializedDocuments;
  readonly confirmedContent?: ContentEvidence;
  readonly segments: WorkspaceReadSegments;
  readonly observations: boolean;
  readonly fileSystem: FileSystem.FileSystem;
  readonly path: Path.Path;
}

/** One physical port owns the last pure result per grammar and selected source.
 * Package staging supplies a private owner with the same lifetime as population. */
const makeSelectedValues = (fileSystem: FileSystem.FileSystem, path: Path.Path) => {
  let selected: Map<string | undefined, { readonly lifetime: object }> | undefined = new Map();
  const owner = (source?: string) => {
    if (!selected) return undefined;
    const key = source === undefined ? undefined : path.resolve(source);
    const previous = selected.get(key);
    if (previous) return previous;
    const token = { lifetime: selected };
    selected.set(key, token);
    return token;
  };
  return {
    values: { fileSystem, path, owner },
    release: () => {
      selected = undefined;
    },
  };
};

/** Bind the selected workspace once. Captures perform no physical work until a reader demands it. */
const makeWorkspaceReadFactory = Effect.gen(function* () {
  const registry = yield* RegistryClientFactory;
  const location = yield* WorkspaceLocation;
  const documents = yield* WorkspaceDocuments;
  const manifests = yield* PackManifests;
  const path = yield* Path.Path;
  const liveFs = yield* FileSystem.FileSystem;
  const canonical = yield* CanonicalNativePath;
  const selection = makeSelectedValues(liveFs, path);
  yield* Effect.addFinalizer(() => Effect.sync(selection.release));
  return {
    values: selection.values,
    location,
    path,
    withRegistryReadPhase: registry.withReadPhase,
    resumeProviderReads: registry.resumeReadPhase,
    liveObservations: Context.make(FileSystem.FileSystem, liveFs).pipe(
      Context.add(CanonicalNativePath, canonical),
      Context.add(CurrentContentSyntax, contentSyntax),
    ),
    capture: ({
      segments,
      observations,
      initialized,
      confirmedContent,
      fileSystem: readFileSystem,
      path: selectedPath,
    }: ReadSource): Effect.Effect<{
      phase: WorkspaceReadPhaseState;
      readers: Context.Context<ReadServices>;
    }> =>
      Effect.gen(function* () {
        let active = true;
        let endReason: WorkspaceReadPhaseEnd | undefined;
        const retirements = new Set<() => void>();
        retirements.add(() => {
          initialized = undefined;
        });
        const close = (reason: WorkspaceReadPhaseEnd = "phase-exit") => {
          if (active) endReason = reason;
          active = false;
          for (const release of retirements) release();
          retirements.clear();
        };
        const invalidate = () => {
          close("mutation");
          segments.current()?.phase.close("mutation");
        };
        const successor = () => (active ? undefined : segments.current());
        const content = confirmedContent ?? makeContentEvidence();
        const physicalLayout =
          location.observationView?.kind === "git-index"
            ? undefined
            : location[initializedDocuments];
        const confirmLayout = (layout: InitializedDocuments) => {
          const versions = makeReadCellTable<string | undefined, never>();
          retirements.add(versions.close);
          return layout.authoredRoots(versions, () => active);
        };
        const authoredRoots =
          observations &&
          physicalLayout?.fileSystem === readFileSystem &&
          physicalLayout.path === selectedPath
            ? confirmLayout(physicalLayout)
            : undefined;
        const observation = makeObservationReadView(readFileSystem, canonical, {
          isActive: () => active,
          invalidate,
          endedBy: () => endReason,
          onRetire: (release) => retirements.add(release),
          cachePhysicalReads: observations,
          ...(location.observationView?.kind !== "git-index" &&
          readFileSystem === liveFs &&
          selectedPath === path
            ? { selectedRoot: { directory: location.baseDir, path } }
            : {}),
          ...(observations && location.observationView?.kind !== "git-index"
            ? {
                directoryNames: workspaceDirectoryNames(
                  readFileSystem,
                  selectedPath,
                  selectedPath.dirname(location.settingsPath),
                  initialized ? authoredRoots?.readDirectory : undefined,
                ),
              }
            : {}),
          ...(authoredRoots ? { initializedRootEntry: authoredRoots.entry } : {}),
          retireProviders: registry.invalidateReadPhase,
          successor: () => successor()?.phase.fileSystem,
          content,
        });
        const io = observation.pipe(
          Context.add(Path.Path, selectedPath),
          Context.add(
            CurrentDirectoryFacts,
            authoredRoots?.wasSearchable
              ? {
                  fileSystem: Context.get(observation, FileSystem.FileSystem),
                  path: selectedPath,
                  searched: authoredRoots.wasSearchable,
                  ...(authoredRoots.beforeListing
                    ? {
                        native: {
                          source: readFileSystem,
                          beforeListing: authoredRoots.beforeListing,
                        },
                      }
                    : {}),
                }
              : undefined,
          ),
        );
        return yield* Effect.gen(function* () {
          let pending = yield* pendingAcceptedResolutions(documents).pipe(
            Effect.map(Option.map((value) => freezeWorkspaceValue(copyWorkspaceDocument(value)))),
          );
          let initialSettings =
            location.initialSettings === undefined
              ? undefined
              : freezeWorkspaceValue(copyWorkspaceDocument(location.initialSettings));
          retirements.add(() => {
            pending = Option.none();
            initialSettings = undefined;
          });
          const retain = <A, E, R>(load: Effect.Effect<A, E, R>, enabled = true) =>
            Effect.gen(function* () {
              let shared = enabled ? yield* Effect.cached(load) : undefined;
              if (enabled)
                retirements.add(() => {
                  shared = undefined;
                });
              return Effect.suspend(() => shared ?? load);
            });
          const loadState = (scope: "project" | "user") => {
            const selected = location[initializedDocuments];
            const same = selected?.fileSystem === readFileSystem && selected.path === selectedPath;
            return freshStateLoadersFor(
              location,
              scope,
              same ? selected.grammarFor(scope) : undefined,
            ).pipe(
              Effect.flatMap((state) =>
                same
                  ? selected.forScope(scope, state, initialized === selected)
                  : Effect.succeed(state),
              ),
              Effect.provideContext(io),
            );
          };
          const project = yield* retain(loadState("project"));
          const user = yield* retain(loadState("user"));
          const stateLoaders = (scope: "project" | "user") =>
            Effect.suspend(
              () =>
                successor()?.phase.stateLoaders(scope) ?? (scope === "project" ? project : user),
            );
          const selectedState = stateLoaders(location.scope);
          const model = yield* retain(
            selectedState.pipe(
              Effect.flatMap((state) => readModelFor(location, location.scope, state)),
              Effect.provideContext(io),
            ),
            observations,
          );
          const capturedDocuments: WorkspaceDocumentsService = {
            ...documents,
            settings: (scope?: "project" | "user") =>
              Effect.gen(function* () {
                if (!active)
                  return yield* (successor()?.phase.documents ?? documents).settings(scope);
                if (location.observationView?.kind === "git-index" && scope === "user") {
                  return createDefaultSettings();
                }
                const selected = yield* stateLoaders(scope ?? location.scope);
                return Option.getOrElse(yield* selected.settings, () =>
                  (scope === undefined || scope === location.scope) && initialSettings !== undefined
                    ? initialSettings
                    : createDefaultSettings(),
                );
              }).pipe(Effect.provideContext(io)),
            acceptedResolutionState: Effect.suspend(() =>
              !active
                ? (successor()?.phase.documents ?? documents).acceptedResolutionState
                : selectedState.pipe(
                    Effect.flatMap((state) => state.lockfile),
                    Effect.map((value) =>
                      Option.isSome(value) ? ("ok" as const) : ("missing" as const),
                    ),
                    Effect.catchTag(
                      [
                        "LockfileIoError",
                        "LockfileParseError",
                        "LockfileDecodeError",
                        "LockfileVersionUnsupported",
                      ],
                      () => Effect.succeed("invalid" as const),
                    ),
                  ),
            ),
            acceptedResolutions: Effect.suspend(() =>
              !active
                ? (successor()?.phase.documents ?? documents).acceptedResolutions
                : Option.isSome(pending)
                  ? Effect.succeed(pending.value)
                  : selectedState.pipe(
                      Effect.flatMap((state) => state.lockfile),
                      Effect.map(
                        Option.getOrElse(
                          () =>
                            ({
                              lockfileVersion: LOCKFILE_VERSION,
                              skills: {},
                            }) satisfies Lockfile,
                        ),
                      ),
                    ),
            ),
          };
          const settings = makeSettingsReader(location, capturedDocuments, {
            isActive: () => active,
            successor: () => successor()?.phase.readers.settings,
          });
          const desired = makeDesiredStateReader(
            location,
            capturedDocuments,
            manifests,
            selectedPath,
            {
              configuredSources: settings.configuredSources,
              isActive: () => active,
              successor: () => successor()?.phase.readers.desired,
              onRetire: (release) => retirements.add(release),
            },
          );
          // Only MCP alias lookup needs the graph; a lock-only query must not
          // evaluate every authored Pack while acquiring its readers.
          const locks = makeLockfileReader(capturedDocuments, desired);
          const layout = yield* Ref.get(location.layout);
          const installRoot = yield* retain(
            desired
              .graph()
              .pipe(Effect.flatMap((graph) => observeInstallRoot({ layout, graph, locks }))),
            observations,
          );
          const capturedRecords = makeWorkspaceRecords(location, desired, locks, {
            model,
            installRoot,
            readers: { desired, settings, locks },
          });
          const liveRecords = makeWorkspaceRecords(location, desired, locks);
          const records: typeof capturedRecords = {
            getInventory: (options) =>
              Effect.suspend(() =>
                (active
                  ? capturedRecords
                  : (successor()?.phase.records ?? liveRecords)
                ).getInventory(options),
              ),
            getExtensionInventory: (type, options) =>
              Effect.suspend(() =>
                (active
                  ? capturedRecords
                  : (successor()?.phase.records ?? liveRecords)
                ).getExtensionInventory(type, options),
              ),
            installation: (type, name) =>
              Effect.suspend(() =>
                (active
                  ? capturedRecords
                  : (successor()?.phase.records ?? liveRecords)
                ).installation(type, name),
              ),
            rows: (type) =>
              Effect.suspend(() =>
                (active ? capturedRecords : (successor()?.phase.records ?? liveRecords)).rows(type),
              ),
          };
          const phase = {
            ...(location.observationView?.kind === "git-index"
              ? {}
              : {
                  physicalSource: {
                    workspace: location,
                    ...(readFileSystem === liveFs && path === selectedPath
                      ? { explicitValues: selection.values.owner }
                      : {}),
                    fileSystem: readFileSystem,
                    settingsPath: location.settingsPath,
                    lockPath: location.lockPath,
                  },
                }),
            ...(authoredRoots?.confirmed ? { confirmAuthoredRoot: authoredRoots.confirmed } : {}),
            confirmedContent: content.transfer,
            location,
            observations: observations,
            readModel: model,
            stateLoaders,
            fileSystem: Context.get(observation, FileSystem.FileSystem),
            readers: { desired, settings, locks },
            records,
            sourceFileSystem: readFileSystem,
            successor,
            segments: segments,
            documents: capturedDocuments,
            retireProviderReads: registry.invalidateReadPhase,
            path: selectedPath,
            onRetire: (release) => {
              if (active) retirements.add(release);
              else release();
            },
            isActive: () => active,
            endedBy: () => endReason,
            close,
          } satisfies WorkspaceReadPhaseState;
          const readers = Context.make(DesiredStateReader, desired).pipe(
            Context.add(SettingsReader, settings),
            Context.add(CurrentContentSyntax, contentSyntax),
            Context.add(LockfileReader, locks),
            Context.add(WorkspaceRecords, records),
            Context.add(ExtensionPaths, makeExtensionPaths(location, settings, locks)),
            Context.add(
              CurrentWorkspaceReadPhaseInvalidation,
              Effect.andThen(Effect.sync(invalidate), registry.invalidateReadPhase),
            ),
            Context.add(CurrentWorkspaceReadPhase, phase),
            Context.merge(io),
          );
          return { phase, readers };
        }).pipe(
          Effect.provideContext(io),
          Effect.onError(() => Effect.sync(close)),
        );
      }),
  };
});

export const WorkspaceOperationsLive = Layer.effectContext(
  Effect.gen(function* () {
    const factory = yield* makeWorkspaceReadFactory;
    const independentIO = factory.liveObservations;
    // A scratch resource may close in a different lexical operation than the one
    // that allocated it. Retire observations of the affected workspace at both changes.
    const openReads = new Set<WorkspaceReadSegments>();
    const workspaceChanged = () => {
      factory.location[initializedDocuments]?.retireInitial();
      for (const segments of openReads) segments.finish("changed-input");
    };
    const run = <A, E, R>(
      mode: WorkspaceReadMode,
      program: Effect.Effect<A, E, R>,
      boundary: "join" | "live-source" | "verification",
      policy?: ContentReadPolicy,
    ): Effect.Effect<A, E, Exclude<R, WorkspaceReads>> =>
      Effect.gen(function* () {
        const fresh = boundary !== "join";
        const initial = factory.location[initializedDocuments];
        const inherited = yield* CurrentWorkspaceReadPhase;
        const callerFs = Option.getOrUndefined(yield* Effect.serviceOption(FileSystem.FileSystem));
        const callerPath = Option.getOrUndefined(yield* Effect.serviceOption(Path.Path));
        const priorSegments = inherited?.segments;
        const body =
          policy === undefined
            ? program
            : Effect.flatMap(CurrentWorkspaceReadPhase, (phase) =>
                withContentRequest(phase, policy, program),
              );
        // A stronger assessment selects fresh directories, documents and derived answers.
        // Its byte reader can confirm earlier immutable content against the same source.
        const request = policy === "revalidate" ? yield* CurrentContentRequest : undefined;
        const confirmContent =
          policy === "revalidate" &&
          inherited?.observations === true &&
          inherited.isActive() &&
          inherited.location === factory.location &&
          (callerFs === undefined || inherited.fileSystem === callerFs) &&
          (callerPath === undefined || inherited.path === callerPath) &&
          (request?.policy !== "revalidate" || request.phase !== inherited);
        // Confirmation supersedes the prior facts for the rest of this execution.
        // The outer operation owns the new segment until its normal exit.
        if (confirmContent && priorSegments?.accepts(callerFs, callerPath)) {
          const successor = yield* priorSegments.serialize(priorSegments.resume(inherited));
          if (successor !== undefined) {
            yield* Effect.annotateCurrentSpan("axm.observation.content-policy", "revalidate");
            return yield* successor.run(Effect.provideService(body, WorkspaceReads, { mode }));
          }
        }
        let confirmed = confirmContent ? inherited.confirmedContent?.() : undefined;
        if (
          !fresh &&
          !confirmContent &&
          inherited?.isActive() &&
          inherited.location === factory.location &&
          (callerFs === undefined || callerFs === inherited.fileSystem) &&
          (callerPath === undefined || callerPath === inherited.path)
        ) {
          yield* Effect.annotateCurrentSpan("axm.work.reused", true);
          return yield* Effect.provideService(body, WorkspaceReads, {
            mode: inherited.observations ? "observations" : "documents",
          });
        }
        if (
          !fresh &&
          !confirmContent &&
          inherited?.location === factory.location &&
          priorSegments?.accepts(callerFs, callerPath)
        ) {
          const successor = priorSegments.current();
          if (successor !== undefined)
            return yield* successor.run(
              policy === "revalidate"
                ? run(mode, program, boundary, policy)
                : Effect.provideService(body, WorkspaceReads, { mode: "observations" }),
            );
        }
        const reason = fresh || confirmContent ? "phase-exit" : "changed-input";
        priorSegments?.finish(reason);
        if (confirmContent)
          yield* Effect.annotateCurrentSpan("axm.observation.content-policy", "revalidate");
        // Reopen an inherited wrapper at its selected source port for a fresh read.
        const fileSystem =
          inherited !== undefined && callerFs === inherited.fileSystem
            ? inherited.location === factory.location
              ? inherited.sourceFileSystem
              : undefined
            : callerFs;
        const path =
          boundary === "live-source" ||
          (inherited !== undefined &&
            callerPath === inherited.path &&
            inherited.location !== factory.location)
            ? factory.path
            : (callerPath ?? factory.path);
        if (inherited !== undefined) {
          inherited.close(reason);
          yield* inherited.retireProviderReads;
        }
        yield* Effect.annotateCurrentSpan("axm.work.reused", false);
        const liveSource = Context.get(independentIO, FileSystem.FileSystem);
        const source = boundary === "live-source" ? liveSource : (fileSystem ?? liveSource);
        let initialized =
          boundary !== "verification" &&
          !inherited &&
          initial?.fileSystem === source &&
          initial.path === path
            ? initial
            : undefined;
        const ports = new WeakSet<FileSystem.FileSystem>();
        const releases = new Set<() => void>();
        let open = true;
        type Captured = Effect.Success<ReturnType<typeof factory.capture>>;
        let selected: Captured | undefined;
        const capture = Effect.suspend(() => {
          const validation = initialized;
          initialized = undefined;
          const previous = confirmed;
          confirmed = undefined;
          return factory.capture({
            observations: mode === "observations",
            fileSystem: source,
            path,
            segments,
            ...(validation ? { initialized: validation } : {}),
            ...(previous ? { confirmedContent: previous } : {}),
          });
        });
        const provide = (captured: Captured): PreparedReadSegment => ({
          phase: captured.phase,
          onRetire: captured.phase.onRetire,
          run: (program) =>
            program.pipe(
              Effect.provideService(CurrentObservationScope, captured.phase),
              Effect.provideContext(captured.readers),
            ),
        });
        const segments: WorkspaceReadSegments = {
          accepts: (fs, selectedPath) =>
            open &&
            mode === "observations" &&
            (fs === undefined || ports.has(fs)) &&
            (selectedPath === undefined || path === selectedPath),
          current: () => (selected?.phase.isActive() ? provide(selected) : undefined),
          resume: (confirm) =>
            Effect.suspend(() => {
              if (!open) return Effect.succeed(undefined);
              if (confirm !== undefined && selected?.phase !== confirm)
                return Effect.succeed(segments.current());
              if (confirm !== undefined) confirmed = confirm.confirmedContent?.();
              selected?.phase.close(confirm === undefined ? "mutation" : "changed-input");
              const retire = confirm === undefined ? Effect.void : confirm.retireProviderReads;
              return retire.pipe(
                Effect.andThen(factory.resumeProviderReads),
                Effect.andThen(capture),
                Effect.map((captured) => {
                  if (!open) {
                    captured.phase.close();
                    return undefined;
                  }
                  selected = captured;
                  ports.add(captured.phase.fileSystem);
                  return provide(captured);
                }),
              );
            }),
          serialize: Semaphore.makeUnsafe(1).withPermit,
          onExit: (release) => releases.add(release),
          finish: (reason) => {
            openReads.delete(segments);
            open = false;
            selected?.phase.close(reason);
            selected = undefined;
            for (const release of releases) release();
            releases.clear();
          },
        };
        return yield* Effect.acquireUseRelease(
          capture,
          (captured) => {
            openReads.add(segments);
            selected = captured;
            ports.add(captured.phase.fileSystem);
            return provide(captured)
              .run(body)
              .pipe(Effect.provideService(WorkspaceReads, { mode }), factory.withRegistryReadPhase);
          },
          ({ phase }) =>
            Effect.suspend(() => {
              segments.finish();
              return Effect.annotateCurrentSpan({
                "axm.work.invalidated": true,
                "axm.invalidation.reason": phase.endedBy() ?? "phase-exit",
              });
            }),
        );
      }).pipe(
        Effect.withSpan("axm.observation.phase", {
          attributes: {
            "axm.observation.boundary": boundary === "join" ? "stable" : boundary,
            "axm.observation.mode": mode,
          },
        }),
      );

    const operations: Context.Service.Shape<typeof WorkspaceOperations> = {
      query: (body, policy) => run("observations", body, "join", policy),
      prepare: (mode, body) =>
        withPreparationResources(
          factory.location,
          mode === "live-source" ? run("observations", body, mode) : run(mode, body, "join"),
        ),
      stagePackage: (populate, allocationFailure) =>
        Effect.gen(function* () {
          const fs = Context.get(independentIO, FileSystem.FileSystem);
          let contained = false;
          const lifetime = yield* Effect.acquireRelease(Scope.make(), (scope, exit) =>
            Scope.close(scope, exit).pipe(
              Effect.ensuring(
                Effect.sync(() => {
                  if (contained) workspaceChanged();
                }),
              ),
            ),
          );
          const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-package-" }).pipe(
            Effect.provideService(Scope.Scope, lifetime),
            Effect.flatMap((temporary) => fs.realPath(temporary)),
            Effect.mapError(allocationFailure),
          );
          contained = [factory.location.projectRoot, factory.location.userHome].some((root) =>
            isLexicallyWithin(factory.path, root, directory),
          );
          if (contained) workspaceChanged();
          const port = packageStagingFileSystem(fs, factory.path, directory);
          const staging = Context.add(independentIO, FileSystem.FileSystem, port);
          const selection = makeSelectedValues(port, factory.path);
          const build = populate(directory).pipe(
            Effect.provideContext(staging),
            Effect.provideService(LiveWorkspaceValues, {
              ...selection.values,
              owner: (source) =>
                source !== undefined &&
                factory.path.isAbsolute(source) &&
                !isLexicallyWithin(factory.path, directory, source) &&
                [factory.location.projectRoot, factory.location.userHome].some((root) =>
                  isLexicallyWithin(factory.path, root, source),
                )
                  ? factory.values.owner(source)
                  : selection.values.owner(source),
            }),
            Effect.ensuring(Effect.sync(selection.release)),
            Effect.provideService(CurrentWorkspaceReadPhase, undefined),
            Effect.provideService(CurrentObservationScope, undefined),
            Effect.withSpan("axm.acquire.stage-package"),
          );
          return yield* contained ? operations[independentWorkspaceReads].live(build) : build;
        }),
      [independentWorkspaceReads]: {
        verify: (body) => run("observations", body, "verification"),
        live: <A, E, R>(body: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
          Effect.gen(function* () {
            factory.location[initializedDocuments]?.retireInitial();
            const inherited = yield* CurrentWorkspaceReadPhase;
            inherited?.segments?.finish();
            inherited?.close();
            if (inherited !== undefined) yield* inherited.retireProviderReads;
            return yield* withWorkspaceDirectoryReads(factory.location, body).pipe(
              Effect.provideContext(independentIO),
              Effect.provideService(
                LiveWorkspaceValues,
                factory.location.observationView?.kind === "git-index" ? undefined : factory.values,
              ),
              Effect.provideService(CurrentWorkspaceReadPhase, undefined),
              Effect.provideService(CurrentObservationScope, undefined),
              (program) => factory.withRegistryReadPhase(program, "live"),
            );
          }),
      },
    };
    // Acquisition and candidate resolution also make pure decisions between read phases.
    // Every input remains freshly selected. The live owner accepts only its bound ports.
    return Context.make(WorkspaceOperations, operations).pipe(
      Context.add(
        LiveWorkspaceValues,
        factory.location.observationView?.kind === "git-index" ? undefined : factory.values,
      ),
      Context.add(CurrentContentSyntax, contentSyntax),
    );
  }),
);
