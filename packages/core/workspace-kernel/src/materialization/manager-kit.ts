/** Shared lifecycle members for per-type materialization managers. */

import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import {
  extensionRefName,
  isExtensionRefOfType,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  WorkspaceRecords,
  workspaceReadPhaseFor,
  type WorkspaceLocationService,
  configuredRowsByName,
  enabledConfiguredEntries,
  isObservedInstalled,
  publishedCanonicalIsInstalled,
  type LockEntry,
  prepareAcceptedCanonicalTransition,
  resolveWorkspaceExtensionRef,
  SCANNER_IO_CONCURRENCY,
  usableAcceptedCanonical,
  usableAcceptedCanonicalRef,
  type ConfiguredRecordRow,
  type DesiredExtensionNode,
  type ExtensionTarget,
  type SettingsReaderService,
  type WorkspaceLayout,
  type WorkspaceRecordsService,
} from "../workspace-state/index.js";
import { LifecyclePostconditionViolated } from "../operations/index.js";
import { SourceHostProviders, WorkspaceCatalog } from "../sources/index.js";
import type { ExtensionManagerFailure } from "./errors.js";
import type { ManagerRequirements } from "./manager-contract.js";

type RefFor<T extends InstallableExtensionType> = Extract<ExtensionRef, { readonly type: T }>;
type TargetFor<T extends InstallableExtensionType> = Extract<ExtensionTarget, { readonly type: T }>;

export interface BaseManagerMembersArgs<
  T extends InstallableExtensionType,
  TFacts,
  R extends ManagerRequirements,
> {
  readonly type: T;
  readonly spanPrefix: string;
  readonly location: WorkspaceLocationService;
  readonly records: WorkspaceRecordsService;
  readonly settings: SettingsReaderService;
  readonly materializeInstall: (args: {
    readonly ref: RefFor<T>;
    readonly force?: boolean;
  }) => Effect.Effect<TFacts, ExtensionManagerFailure, R>;
  /** How a verified retained package is realized; normally install from its accepted ref. */
  readonly retained?: (args: {
    readonly target: TargetFor<T>;
    readonly ref: RefFor<T>;
  }) => Effect.Effect<TFacts, ExtensionManagerFailure, R>;
}

/**
 * Bind common installation checks and retained-package transitions to a manager. Missing or
 * mismatched retained content fails its postcondition.
 */
export const makeBaseManagerMembers = <
  T extends InstallableExtensionType,
  TFacts,
  R extends ManagerRequirements,
>(
  args: BaseManagerMembersArgs<T, TFacts, R>,
) => ({
  isInstalled: ({
    target,
    published,
  }: {
    readonly target: ExtensionTarget;
    readonly published?: LockEntry;
  }) =>
    Effect.gen(function* () {
      if (published !== undefined)
        return yield* publishedCanonicalIsInstalled(
          yield* Ref.get(args.location.layout),
          args.type,
          target.name,
          published,
        );
      const phase = yield* workspaceReadPhaseFor(args.location);
      return yield* isObservedInstalled(phase?.records ?? args.records, args.type, target.name);
    }).pipe(Effect.withSpan(`${args.spanPrefix}.isInstalled`)),
  materializeRetained: ({ target }: { readonly target: TargetFor<T> }) =>
    Effect.gen(function* () {
      const canonical = yield* usableAcceptedCanonical({ type: args.type, name: target.name });
      if (Option.isNone(canonical) || !isExtensionRefOfType(canonical.value.ref, args.type)) {
        return yield* new LifecyclePostconditionViolated({
          postcondition: "materialize-observable",
          targetType: args.type,
          targetName: target.name,
        });
      }
      const ref = canonical.value.ref;
      const realize =
        args.retained === undefined
          ? args.materializeInstall({ ref })
          : args.retained({ target, ref });
      return yield* realize;
    }).pipe(Effect.withSpan(`${args.spanPrefix}.materializeRetained`)),
  prepareSourceTransition: ({ ref }: { readonly ref: RefFor<T> }) =>
    prepareAcceptedCanonicalTransition({
      type: args.type,
      name: extensionRefName(ref),
      ref,
    }).pipe(Effect.withSpan(`${args.spanPrefix}.prepareSourceTransition`)),
  getConfiguredSource: ({ target }: { readonly target: ExtensionTarget }) =>
    Effect.gen(function* () {
      const phase = yield* workspaceReadPhaseFor(args.location);
      const configured = yield* (phase?.readers.settings ?? args.settings).entries(args.type);
      return Option.fromUndefinedOr(configured[target.name]?.source);
    }).pipe(Effect.withSpan(`${args.spanPrefix}.getConfiguredSource`)),
  /** A withdrawn extension releases the accepted resolution recorded under its own name. */
  withdrawnResolutionKeys: ({ target }: { readonly target: ExtensionTarget }) =>
    Effect.succeed([target.name]),
});

/**
 * Capture the workspace state ports and source integration a manager layer
 * depends on. `provide` hands exactly those services to a member effect, so
 * the platform stays in the member's `R` while the layer's own dependencies do
 * not leak to its callers.
 */
export const captureManagerServices = Effect.gen(function* () {
  const location = yield* WorkspaceLocation;
  const settings = yield* SettingsReader;
  const lockfile = yield* LockfileReader;
  const desiredState = yield* DesiredStateReader;
  const records = yield* WorkspaceRecords;
  const sources = yield* SourceHostProviders;
  const catalog = yield* WorkspaceCatalog;
  const services = Context.make(WorkspaceLocation, location).pipe(
    Context.add(SettingsReader, settings),
    Context.add(LockfileReader, lockfile),
    Context.add(DesiredStateReader, desiredState),
    Context.add(WorkspaceRecords, records),
    Context.add(SourceHostProviders, sources),
    Context.add(WorkspaceCatalog, catalog),
  );
  return {
    location,
    settings,
    lockfile,
    desiredState,
    records,
    sources,
    catalog,
    /** Mutation members retain the live construction dependencies. */
    provide: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.provideContext(effect, services),
    /** Planning helpers resolve the executing phase before composing their dependencies. */
    provideRead: <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      workspaceReadPhaseFor(location).pipe(
        Effect.flatMap((phase) =>
          Effect.provideContext(
            effect,
            phase === undefined
              ? services
              : services.pipe(
                  Context.add(SettingsReader, phase.readers.settings),
                  Context.add(LockfileReader, phase.readers.locks),
                  Context.add(DesiredStateReader, phase.readers.desired),
                  Context.add(WorkspaceRecords, phase.records),
                ),
          ),
        ),
      ),
  };
});

/**
 * Enumerate accepted candidates of one kind from the supplied names and propagate manager read
 * failures.
 */
export const listMaterializableFromAccepted = <T extends InstallableExtensionType>(args: {
  readonly type: T;
  readonly names: Effect.Effect<
    ReadonlyArray<string>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  /**
   * A ref this call already resolved for an authored package, when the
   * accepted restoration would resolve the same package with the same inputs.
   */
  readonly preparedWorkspaceRef?: (
    desired: DesiredExtensionNode,
    resolution: { readonly layout: WorkspaceLayout; readonly scope: WorkspaceScope },
  ) => Option.Option<ExtensionRef>;
}): Effect.Effect<
  ReadonlyArray<Extract<ExtensionRef, { readonly type: T }>>,
  ExtensionManagerFailure,
  ManagerRequirements
> =>
  Effect.gen(function* () {
    const names = yield* args.names;
    const refs = yield* Effect.forEach(
      names,
      (name) =>
        usableAcceptedCanonicalRef({
          type: args.type,
          name,
          ...(args.preparedWorkspaceRef === undefined
            ? {}
            : { preparedWorkspaceRef: args.preparedWorkspaceRef }),
        }).pipe(Effect.map(Option.filter(isExtensionRefOfType(args.type)))),
      { concurrency: 16 },
    );
    return refs.flatMap((ref) => (Option.isSome(ref) ? [ref.value] : []));
  });

export interface DiskRefEnvironment {
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly scope: WorkspaceScope;
  readonly layout: WorkspaceLayout;
}

/**
 * The configured `args.type` entries whose enabled workspace source resolves
 * on disk to a ref of that type, in configured order.
 */
export const listMaterializableFromDisk = <T extends InstallableExtensionType>(args: {
  readonly type: T;
  readonly records: WorkspaceRecordsService;
  /** A caller composing disk and accepted refs may already have read the rows. */
  readonly configured?: Readonly<Record<string, ConfiguredRecordRow>>;
  readonly env: DiskRefEnvironment;
}): Effect.Effect<
  ReadonlyArray<RefFor<T>>,
  ExtensionManagerFailure,
  FileSystem.FileSystem | Path.Path
> =>
  (args.configured === undefined
    ? args.records.rows(args.type).pipe(Effect.map(configuredRowsByName))
    : Effect.succeed(args.configured)
  ).pipe(
    Effect.flatMap((configured) =>
      Effect.forEach(
        enabledConfiguredEntries(configured),
        ([settingsName, entry]) =>
          entry.source !== undefined && isWorkspaceSourceLocator(entry.source)
            ? resolveWorkspaceExtensionRef({
                settingsName,
                source: entry.source,
                expectedType: args.type,
                layout: args.env.layout,
                scope: args.env.scope,
              }).pipe(
                Effect.provideService(FileSystem.FileSystem, args.env.fs),
                Effect.provideService(Path.Path, args.env.path),
                Effect.map(Option.liftPredicate(isExtensionRefOfType(args.type))),
              )
            : Effect.succeed(Option.none<RefFor<T>>()),
        { concurrency: SCANNER_IO_CONCURRENCY },
      ),
    ),
    Effect.map((refs) => refs.filter(Option.isSome).map((ref) => ref.value)),
  );
