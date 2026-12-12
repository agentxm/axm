import { isDeepStrictEqual } from "node:util";
import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
import { makeReadCellTable } from "../../operations/index.js";
import { copyWorkspaceDocument } from "../desired/copy-document.js";
import { workspaceReadPhaseFor } from "./read-phase.js";
import type {
  DesiredStateReaderService,
  DesiredStateEvaluation,
  SettingsReaderService,
} from "./read-contracts.js";
export type { DesiredStateReaderService, DesiredStateEvaluation } from "./read-contracts.js";
import { copyProspectivePack } from "./desired-evaluation-inputs.js";
/**
 * Desired-state reader: captures the explicit input view one evaluation
 * derives from, evaluates it, and re-evaluates a captured base under a
 * proposal without publishing it. Collection reads each relevant document
 * once; evaluation reads nothing.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { defaultRegistrySelection, mergeSources } from "./registry-selection.js";
import type { RegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as ServiceMap from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";

import type { PackManifest } from "@agentxm/extension-model/unstable/packs/manifest-schema";
import { LOCKFILE_NAME } from "@agentxm/extension-model/unstable/workspace-files";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { LOCKFILE_VERSION, type Lockfile } from "../desired/lockfile/schema.js";
import type { Settings, SourceHostConfig } from "../desired/settings/schema.js";
import { configuredPackIdentity } from "./desired-configured-identity.js";
import type {
  DesiredEvaluationInputs,
  DesiredInputRead,
  ObservedPackDocument,
} from "./desired-evaluation-inputs.js";
import { ownDesiredStateEvaluation } from "./desired-state-snapshot.js";
import type { WorkspaceStateReadFailure } from "./contracts.js";
import type { DesiredStateGraph, ProspectivePackRef } from "./desired-state-graph.js";
import { unresolvedPackRoutes } from "./desired-state-queries.js";
import { WorkspaceDocuments, type WorkspaceDocumentsService } from "./documents.js";
import { DesiredPackGraphIncomplete } from "./errors.js";
import {
  resolveProjectWorkspaceStatePaths,
  resolveUserWorkspaceLayout,
  type WorkspaceLayout,
} from "./layout.js";
import { WorkspaceLocation, type WorkspaceLocationService } from "./location.js";
import { computePackManifestContentIdentity } from "./pack-manifest-content-identity.js";
import { PackManifests, type PackManifestsPort } from "./pack-manifests.js";

export class DesiredStateReader extends ServiceMap.Service<
  DesiredStateReader,
  DesiredStateReaderService
>()("@agentxm/workspace-kernel/workspace-state/workspace/desired-state-reader/DesiredStateReader") {
  /**
   * Read the current scope's graph, propagating workspace read failures.
   * Use the service method when evaluating explicit candidate inputs.
   *
   * @example
   * ```ts
   * import { DesiredStateReader } from "@agentxm/workspace-kernel/workspace-state"
   * import * as Effect from "effect/Effect"
   *
   * const current = DesiredStateReader.graph
   * const captured = DesiredStateReader.evaluation.pipe(Effect.map((state) => state.inputs))
   * ```
   */
  static readonly graph: Effect.Effect<
    DesiredStateGraph,
    WorkspaceStateReadFailure,
    DesiredStateReader
  > = DesiredStateReader.use((reader) => reader.graph());

  /** Read the current graph with its captured inputs, propagating workspace read failures. */
  static readonly evaluation: Effect.Effect<
    DesiredStateEvaluation,
    WorkspaceStateReadFailure,
    DesiredStateReader
  > = DesiredStateReader.use((reader) => reader.evaluate());
}

/** What one collection pass observes from. */
export interface CaptureDesiredStateInputsArgs {
  readonly manifests: PackManifestsPort;
  readonly baseDir: string;
  readonly scope?: WorkspaceScope;
  readonly settings: Settings;
  /** The other scope's settings; Registry bindings inherit from them. */
  readonly inheritedSettings?: Settings;
  readonly builtInSources?: ReadonlyArray<SourceHostConfig>;
  /** Explicit bindings replace derivation; a test seam supplies them directly. */
  readonly defaultRegistry?: string;
  readonly registryEndpoints?: Readonly<Record<string, RegistryEndpoint>>;
  readonly layout?: WorkspaceLayout;
  readonly acceptedResolutions?: Lockfile;
  /** Proposed manifests that supersede the materialized copy of the Pack they name. */
  readonly prospectivePacks?: ReadonlyArray<ProspectivePackRef>;
  /** A captured view whose authored documents are reused when still located at the same path. */
  readonly reuse?: DesiredEvaluationInputs;
  /** The authoritative documents the caller already read for this collection. */
  readonly readSet?: ReadonlyArray<DesiredInputRead>;
}

const registryEndpointsOf = (
  sources: ReadonlyArray<SourceHostConfig>,
): Readonly<Record<string, RegistryEndpoint>> =>
  Object.fromEntries(
    sources.flatMap((source) =>
      source.type === "registry" ? [[source.name, source.location] as const] : [],
    ),
  );

/**
 * Capture the explicit input view: derive the Registry bindings from the
 * selected and inherited settings, then locate and observe each configured
 * authored Pack's document once. External Packs use accepted declarations. A proposal's manifest is recorded with its
 * provenance instead of being read.
 */
export const captureDesiredStateInputs = Effect.fnUntraced(function* (
  args: CaptureDesiredStateInputsArgs,
): Effect.fn.Return<DesiredEvaluationInputs> {
  const scope = args.scope ?? "project";
  const settings = args.settings;
  const inheritedSettings = args.inheritedSettings ?? {};
  const project = scope === "project" ? settings : inheritedSettings;
  const user = scope === "project" ? inheritedSettings : settings;
  const defaultRegistry = args.defaultRegistry ?? defaultRegistrySelection(project, user).name;
  const registryEndpoints =
    args.registryEndpoints ??
    registryEndpointsOf(
      mergeSources(project.sources ?? [], user.sources ?? [], args.builtInSources ?? []),
    );
  const acceptedResolutions: Lockfile = args.acceptedResolutions ?? {
    lockfileVersion: LOCKFILE_VERSION,
    skills: {},
  };
  const prospectivePacks = (args.prospectivePacks ?? []).map(copyProspectivePack);
  const reusable = new Map(
    (args.reuse?.packDocuments ?? [])
      .filter((document) => document.provenance.kind === "authored")
      .map((document) => [document.settingsName, document] as const),
  );

  const packDocuments: ObservedPackDocument[] = [];
  for (const [settingsName, entry] of Object.entries(settings.packs ?? {})) {
    const accepted = acceptedResolutions.packs?.[settingsName];
    const identify = (hint: ProspectivePackRef | undefined) =>
      configuredPackIdentity(
        settingsName,
        entry.source,
        settings,
        defaultRegistry,
        registryEndpoints,
        accepted,
        hint,
      );
    // A proposal applies to the entry whose identity it names.
    const proposal = prospectivePacks.find(
      (ref) => identify(ref)?.fqn === `${ref.owner}/packs/${ref.pack.name}`,
    );
    const identity = identify(proposal);
    if (identity === undefined) continue;
    if (proposal !== undefined) {
      const manifest: PackManifest = {
        owner: proposal.owner,
        type: "pack",
        name: proposal.pack.name,
        version: proposal.version,
        dependencies: proposal.pack.dependencies,
      };
      packDocuments.push({
        settingsName,
        path: `proposed ${proposal.owner}/packs/${proposal.pack.name}`,
        relativePath: `proposed ${proposal.owner}/packs/${proposal.pack.name}`,
        observation: {
          status: "decoded",
          manifest,
          contentIdentity: yield* computePackManifestContentIdentity(manifest),
        },
        provenance: { kind: "proposed", ref: proposal },
      });
      continue;
    }
    if (identity.identity.authority !== "workspace") {
      const lockPath =
        args.readSet?.find((read) => read.role === "accepted-resolutions")?.path ?? LOCKFILE_NAME;
      const rowPath = `${LOCKFILE_NAME}#packs.${settingsName}`;
      packDocuments.push({
        settingsName,
        path: `${lockPath}#packs.${settingsName}`,
        relativePath: rowPath,
        observation:
          accepted === undefined
            ? { status: "absent" }
            : {
                status: "decoded",
                manifest: {
                  owner: accepted.identity.owner,
                  type: "pack",
                  name: accepted.identity.name,
                  version: accepted.manifestVersion,
                  dependencies: accepted.dependencies,
                },
                contentIdentity: accepted.manifestContentIdentity,
              },
        provenance: { kind: "accepted-lock", lockPath, settingsName },
      });
      continue;
    }
    const located = args.manifests.locate({
      owner: identity.owner,
      name: identity.name,
      relativeTo: args.baseDir,
      workspace:
        args.layout === undefined ? { baseDir: args.baseDir, settings } : { layout: args.layout },
    });
    const reused = reusable.get(settingsName);
    if (reused !== undefined && reused.path === located.path) {
      packDocuments.push(reused);
      continue;
    }
    const observation = yield* located.manifest;
    packDocuments.push({
      settingsName,
      path: located.path,
      relativePath: located.relativePath,
      observation,
      provenance: { kind: "authored" },
    });
  }

  return {
    scope,
    settings,
    inheritedSettings,
    defaultRegistry,
    registryEndpoints,
    acceptedResolutions,
    packDocuments,
    readSet: [
      ...(args.readSet ?? []),
      ...packDocuments.flatMap((document) =>
        document.provenance.kind === "authored"
          ? [{ path: document.path, role: "pack-manifest" as const }]
          : [],
      ),
    ],
  };
});

interface DesiredEvaluationLifetime {
  readonly configuredSources: SettingsReaderService["configuredSources"];
  readonly successor?: () => DesiredStateReaderService | undefined;
  readonly isActive: () => boolean;
  readonly onRetire: (release: () => void) => void;
}

/** Own proposed inputs at request construction. Equivalent owned proposals share one evaluation. */
const observedEvaluations = (
  load: DesiredStateReaderService["evaluate"],
  lifetime: DesiredEvaluationLifetime,
): DesiredStateReaderService["evaluate"] => {
  type Input = Parameters<typeof load>[0];
  type Evaluation = ReturnType<typeof load>;
  const cells = makeReadCellTable<Effect.Success<Evaluation>, Effect.Error<Evaluation>, Input>();
  const proposals: Array<NonNullable<Input>> = [];
  lifetime.onRetire(() => {
    proposals.length = 0;
    cells.clear();
  });
  return (options) => {
    // Inherited settings come from the phase's own documents, including for a retained reader.
    const candidate =
      options === undefined
        ? undefined
        : copyWorkspaceDocument({
            ...(options.settings === undefined ? {} : { settings: options.settings }),
            ...(options.acceptedResolutions === undefined
              ? {}
              : { acceptedResolutions: options.acceptedResolutions }),
            ...(options.prospectivePacks === undefined
              ? {}
              : { prospectivePacks: options.prospectivePacks.map(copyProspectivePack) }),
          });
    return withWork(
      Effect.suspend(() => {
        const successor = lifetime.successor?.();
        if (successor !== undefined) return successor.evaluate(candidate);
        const work = Effect.annotateCurrentSpan("axm.work.count", 1).pipe(
          Effect.andThen(load(candidate)),
          Effect.withSpan("axm.resolve.desired-state"),
        );
        if (!lifetime.isActive())
          return annotateWork({
            "axm.cache.outcome": "bypass",
            "axm.work.executed": 1,
            "axm.work.reused-count": 0,
          }).pipe(Effect.andThen(work));
        let key: Input = candidate;
        if (candidate !== undefined) {
          const equal = proposals.find(
            (owned) => owned === candidate || isDeepStrictEqual(owned, candidate),
          );
          if (equal === undefined) proposals.push(candidate);
          else key = equal;
        }
        return cells.read(key, work);
      }),
      "axm.resolve.desired-state-reuse",
      { attributes: { "axm.work.requested": 1 } },
    );
  };
};

export const makeDesiredStateReader = (
  location: WorkspaceLocationService,
  documents: WorkspaceDocumentsService,
  manifests: PackManifestsPort,
  path: Path.Path,
  lifetime?: DesiredEvaluationLifetime,
): DesiredStateReaderService => {
  const inheritedScope: WorkspaceScope = location.scope === "project" ? "user" : "project";
  const inheritedSettingsPath =
    location.scope === "project"
      ? resolveUserWorkspaceLayout(location.userHome).pipe(
          Effect.map((layout) => layout.settingsPath),
          Effect.provideService(Path.Path, path),
        )
      : Effect.succeed(resolveProjectWorkspaceStatePaths(path, location.projectRoot).settingsPath);
  const authoritativeReads = (inheritedPath: string): ReadonlyArray<DesiredInputRead> => [
    { path: location.settingsPath, role: "settings" },
    { path: inheritedPath, role: "inherited-settings" },
    { path: location.lockPath, role: "accepted-resolutions" },
  ];

  const load: DesiredStateReaderService["evaluate"] = Effect.fn("DesiredStateReader.evaluate")(
    function* (options) {
      const settings = options?.settings ?? (yield* documents.settings());
      const inheritedSettings =
        options?.inheritedSettings ?? (yield* documents.settings(inheritedScope));
      const layout = yield* Ref.get(location.layout);
      const acceptedResolutions =
        options?.acceptedResolutions ?? (yield* documents.acceptedResolutions);
      // A graph with authoritative settings uses the same source precedence as catalog lookups.
      const sharedSources =
        lifetime?.isActive() && options?.settings === undefined
          ? yield* lifetime.configuredSources
          : undefined;
      const inputs = yield* captureDesiredStateInputs({
        manifests,
        baseDir: location.baseDir,
        scope: location.scope,
        settings,
        inheritedSettings,
        builtInSources: location.builtInSources,
        ...(sharedSources === undefined
          ? {}
          : { registryEndpoints: registryEndpointsOf(sharedSources) }),
        layout,
        acceptedResolutions,
        ...(options?.prospectivePacks === undefined
          ? {}
          : { prospectivePacks: options.prospectivePacks }),
        readSet: authoritativeReads(yield* inheritedSettingsPath),
      });
      return ownDesiredStateEvaluation(inputs);
    },
  );

  // Ports bound before execution still demand the selected operation's evaluation.
  const evaluate: DesiredStateReaderService["evaluate"] =
    lifetime === undefined
      ? (options) =>
          Effect.flatMap(
            workspaceReadPhaseFor(location),
            (phase) => phase?.readers.desired.evaluate(options) ?? load(options),
          )
      : observedEvaluations(load, lifetime);
  const graph: DesiredStateReaderService["graph"] = (options) =>
    Effect.map(evaluate(options), (evaluation) => evaluation.graph);

  const propose: DesiredStateReaderService["propose"] = Effect.fn("DesiredStateReader.propose")(
    function* (base, settings) {
      const baseInputs = base.inputs;
      const layout = yield* Ref.get(location.layout);
      const inputs = yield* captureDesiredStateInputs({
        manifests,
        baseDir: location.baseDir,
        scope: baseInputs.scope,
        settings,
        inheritedSettings: baseInputs.inheritedSettings,
        builtInSources: location.builtInSources,
        layout,
        acceptedResolutions: baseInputs.acceptedResolutions,
        prospectivePacks: baseInputs.packDocuments.flatMap((document) =>
          document.provenance.kind === "proposed" ? [document.provenance.ref] : [],
        ),
        reuse: baseInputs,
        readSet: baseInputs.readSet.filter((read) => read.role !== "pack-manifest"),
      });
      return ownDesiredStateEvaluation(inputs);
    },
  );

  return {
    evaluate,
    graph,
    propose,
    isRequiredByInstalledPack: Effect.fnUntraced(function* (target) {
      if (target.type === "pack") return false;
      const current = yield* graph();
      // A negative answer needs every active Pack's routes established.
      if (unresolvedPackRoutes(current).length > 0) {
        return yield* new DesiredPackGraphIncomplete();
      }
      return current.nodes.some(
        (node) =>
          node.type === target.type &&
          node.name === target.name &&
          node.origins.some((origin) => origin.type === "pack"),
      );
    }),
  };
};

export const DesiredStateReaderLive: Layer.Layer<
  DesiredStateReader,
  never,
  WorkspaceLocation | WorkspaceDocuments | PackManifests | Path.Path
> = Layer.effect(
  DesiredStateReader,
  Effect.gen(function* () {
    return makeDesiredStateReader(
      yield* WorkspaceLocation,
      yield* WorkspaceDocuments,
      yield* PackManifests,
      yield* Path.Path,
    );
  }),
);
