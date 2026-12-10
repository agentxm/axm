/**
 * Fresh proof that an install would preserve both accepted intent and physical output.
 *
 * The proof is composed from pieces that a batch observation of many entries
 * shares, so one entry's preflight and the batch decide by the same predicate:
 * which refs and desired nodes may settle at all, whether a declaration
 * re-declares the recorded intent, whether a resolved ref restores the
 * accepted resolution, the row each native observer is asked for, and the
 * native predicate the observer's answer must meet.
 */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { DistributionDescriptorSchema } from "@agentxm/extension-model/unstable/extensions/refs/ref-base";
import type { PackRef } from "@agentxm/extension-model/unstable/extensions/refs/pack";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { extensionRefName } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { parseRegistrySourceRef } from "@agentxm/extension-model/unstable/extensions";
import { kernelFailureToStepFailure } from "../failure-rendering.js";
import { observeSourceRefContentKey } from "../../acquisition/index.js";
import {
  acceptedLockedResolutionRef,
  computePackManifestContentIdentity,
  ConfiguredAgentOutcomesProvider,
  DesiredStateReader,
  LockfileReader,
  observeDesiredCanonical,
  SettingsReader,
  WorkspaceLocation,
  prepareWorkspaceRead,
  type AcceptedCanonicalObservation,
  type ConfiguredAgentOutcomesRequest,
  type ConfiguredExtensionObservation,
  type DesiredExtensionNode,
} from "../../workspace-state/index.js";

const sameDistribution = Schema.toEquivalence(Schema.UndefinedOr(DistributionDescriptorSchema));

/** The root declaration an install step re-declares. */
export interface InstallDeclaration {
  readonly name: string;
  readonly versionRange: Option.Option<string>;
}

/** What the settings declaration of one desired node states, read from that node. */
export interface SettledDeclarationFacts {
  readonly name: string;
  /** Whether a settings origin declares exactly the node's own source. */
  readonly declaredInSettings: boolean;
  /** The Registry range the node's source states; absent for any other source. */
  readonly versionRange: string | undefined;
}

/**
 * Whether a ref names content an install may find already in place. Local
 * paths are mutable, so their materializer must validate source reuse;
 * authored content and connection configuration have separate contracts.
 */
export const refMaySettle = (ref: ExtensionRef): boolean =>
  ref.refType !== "workspace" && ref.refType !== "local" && ref.type !== "mcp-server";

/** The node's source when it is an enabled external desired node, else nothing. */
export const settleableSource = (node: DesiredExtensionNode): string | undefined =>
  !node.enabled || node.identity.authority === "workspace" || node.identity.authority === "bundled"
    ? undefined
    : node.source;

export const declarationFactsOf = (
  node: DesiredExtensionNode,
  source: string,
): SettledDeclarationFacts => ({
  name: node.name,
  declaredInSettings: node.origins.some(
    (origin) => origin.type === "settings" && origin.source === source,
  ),
  versionRange: parseRegistrySourceRef(source)?.versionRange,
});

/** Whether `declaration`, when an install makes one, re-declares the recorded intent. */
export const redeclaresIntent = (
  declaration: InstallDeclaration | undefined,
  facts: SettledDeclarationFacts,
): boolean =>
  declaration === undefined ||
  (declaration.name === facts.name &&
    facts.declaredInSettings &&
    Option.getOrUndefined(declaration.versionRange) === facts.versionRange);

const packManifestIdentity = (ref: PackRef) =>
  computePackManifestContentIdentity({
    owner: ref.owner,
    type: "pack",
    name: ref.pack.name,
    version: ref.version,
    dependencies: ref.pack.dependencies,
  });

/**
 * Whether `ref` restores the accepted resolution: the same content key and
 * distribution and, for a Pack, the same manifest identity.
 */
export const restoresAcceptedResolution = (
  ref: ExtensionRef,
  accepted: ExtensionRef,
): Effect.Effect<boolean> =>
  Effect.gen(function* () {
    if ((yield* observeSourceRefContentKey(accepted)) !== (yield* observeSourceRefContentKey(ref)))
      return false;
    if (
      !sameDistribution(
        "distribution" in accepted ? accepted.distribution : undefined,
        "distribution" in ref ? ref.distribution : undefined,
      )
    )
      return false;
    if (ref.type !== "pack") return true;
    if (accepted.type !== "pack") return false;
    return (yield* packManifestIdentity(accepted)) === (yield* packManifestIdentity(ref));
  });

/** The observation a Pack's usable canonical package settles with: it projects nothing itself. */
export const settledPackObservation: ConfiguredExtensionObservation = {
  agentOutcomes: [],
  nativeLocations: [],
};

/** The row a native observer is asked for an entry whose canonical package is usable. */
export const satisfiedInstallRow = (
  name: string,
  canonical: AcceptedCanonicalObservation,
): ConfiguredAgentOutcomesRequest["rows"][number] => ({
  name,
  targetState: "enabled",
  installed: true,
  acceptedCanonical: Object.freeze(canonical),
});

/**
 * Whether native output is current: some native location exists, every
 * configured agent's outcome is current, and every location is an unchanged
 * owned or declared unit, or an absent one nothing consumes and no shared
 * skills policy requires.
 */
export const nativeOutputCurrent = (
  observation: ConfiguredExtensionObservation | undefined,
): observation is ConfiguredExtensionObservation =>
  observation !== undefined &&
  observation.nativeLocations.length > 0 &&
  observation.agentOutcomes.every((outcome) => outcome.outcome === "current") &&
  observation.nativeLocations.every(
    (unit) =>
      (unit.state === "unchanged" &&
        (unit.ownership === "owned" || unit.ownership === "declared")) ||
      (unit.state === "absent" &&
        unit.configuredConsumers.length === 0 &&
        !unit.policyReasons.includes("workspace-shared-skills")),
  );

/**
 * The install preflight: the native observation proving that installing `ref`,
 * declaring `declaration` when it declares one, would change nothing, or
 * nothing when it would. A forced install is never satisfied.
 */
export const observeSatisfiedInstall = (args: {
  readonly ref: ExtensionRef;
  readonly force?: boolean;
  readonly declaration?: InstallDeclaration;
}) =>
  prepareWorkspaceRead(
    "documents",
    Effect.gen(function* () {
      if (args.force === true || !refMaySettle(args.ref))
        return Option.none<ConfiguredExtensionObservation>();
      const name = extensionRefName(args.ref);
      const desired = yield* DesiredStateReader;
      const evaluation = yield* desired.evaluate();
      const node = evaluation.graph.nodes.find(
        (node) => node.type === args.ref.type && node.name === name,
      );
      const source = node === undefined ? undefined : settleableSource(node);
      if (node === undefined || source === undefined) return Option.none();
      if (!redeclaresIntent(args.declaration, declarationFactsOf(node, source)))
        return Option.none();
      const accepted = yield* acceptedLockedResolutionRef({ type: node.type, name });
      if (Option.isNone(accepted) || !(yield* restoresAcceptedResolution(args.ref, accepted.value)))
        return Option.none();
      const canonical = yield* observeDesiredCanonical(node);
      if (canonical.observation.status !== "usable") return Option.none();
      if (node.type === "pack") return Option.some(settledPackObservation);
      const providers = yield* Effect.serviceOption(ConfiguredAgentOutcomesProvider);
      if (Option.isNone(providers)) return Option.none();
      const observe = providers.value.byExtensionType[node.type];
      if (observe === undefined) return Option.none();
      const location = yield* WorkspaceLocation;
      const settings = yield* SettingsReader;
      const locks = yield* LockfileReader;
      const observation = (yield* observe({
        readers: { settings, locks, desired },
        type: node.type,
        state: "current",
        scope: location.scope,
        agentIds: evaluation.inputs.settings.agents ?? [],
        rows: [satisfiedInstallRow(name, canonical)],
      })).get(name);
      return nativeOutputCurrent(observation) ? Option.some(observation) : Option.none();
    }),
  ).pipe(Effect.mapError(kernelFailureToStepFailure));
