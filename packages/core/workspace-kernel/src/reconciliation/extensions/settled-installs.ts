/**
 * One observation of which accepted installs are already settled in place.
 *
 * An entry is settled when the install preflight would find it satisfied for
 * a ref that re-declares its accepted resolution: its accepted canonical
 * package is usable and its native output is current. The observation
 * evaluates that predicate for many desired nodes at once, from the same
 * pieces the preflight composes, with one canonical observation per node and
 * one native observer request per extension type. It records what each
 * settled entry was observed against, so a resolved ref can later be matched
 * without observing again, and the same observation can be repeated under
 * the workspace lock.
 *
 * @experimental This API is unstable and may change without notice.
 */
import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { sourceRefContentKey } from "../../acquisition/index.js";
import {
  acceptedLockedResolutionRef,
  acceptedRowKey,
  ConfiguredAgentOutcomesProvider,
  DesiredStateReader,
  LockfileReader,
  observeDesiredCanonical,
  retainedPackageBindings,
  SettingsReader,
  WorkspaceLocation,
  withWorkspaceObservationReadView,
  type AcceptedCanonicalObservation,
  type ConfiguredExtensionObservation,
  type DesiredExtensionNode,
} from "../../workspace-state/index.js";
import {
  declarationFactsOf,
  nativeOutputCurrent,
  redeclaresIntent,
  refMaySettle,
  restoresAcceptedResolution,
  satisfiedInstallRow,
  settleableSource,
  settledPackObservation,
  type InstallDeclaration,
  type SettledDeclarationFacts,
} from "./satisfied-install.js";

/** One accepted install observed settled, with the identity it was observed against. */
export interface SettledInstall {
  readonly type: ExtensionType;
  readonly name: string;
  /** The accepted resolution the observation verified. */
  readonly acceptedRef: ExtensionRef;
  /** `sourceRefContentKey(acceptedRef)`. */
  readonly acceptedContentKey: string;
  /** What the node's settings declaration stated when it was observed. */
  readonly declaration: SettledDeclarationFacts;
  /** The usable canonical package, relative to the workspace base directory. */
  readonly canonicalPath: string;
  readonly scope: WorkspaceScope;
  /**
   * The retained package the accepted row binds. An observation that settles
   * one entry of a package settles every desired node bound to that package.
   */
  readonly packageKey: string;
  /** Native locations and agent outcomes; empty for a Pack, which projects nothing itself. */
  readonly observation: ConfiguredExtensionObservation;
}

/** Settled entries keyed `type:name`. */
export type SettledInstalls = ReadonlyMap<string, SettledInstall>;

/** What observing settled installs reads; the native observer is optional. */
type SettledInstallRequirements =
  | FileSystem.FileSystem
  | Path.Path
  | WorkspaceLocation
  | SettingsReader
  | LockfileReader
  | DesiredStateReader;

const settledKey = (type: ExtensionType, name: string) => `${type}:${name}`;

/**
 * Native observers run in this order. Rule and Knowledge come last: their
 * instruction observation may write a transient probe, which retires a
 * shared observation for every read after it.
 */
const nativeObservationOrder: ReadonlyArray<ExtensionType> = [
  "skill",
  "subagent",
  "hook",
  "rule",
  "knowledge",
];

/** A node that passed every check the preflight makes before asking a native observer. */
interface DocumentedNode {
  readonly node: DesiredExtensionNode;
  readonly declaration: SettledDeclarationFacts;
  readonly accepted: ExtensionRef;
  readonly canonical: AcceptedCanonicalObservation;
  readonly canonicalPath: string;
  readonly packageKey: string;
}

const observeSettled = (
  select: (node: DesiredExtensionNode) => boolean,
  packages: "whole" | "per-entry",
): Effect.Effect<SettledInstalls, never, SettledInstallRequirements> =>
  withWorkspaceObservationReadView(
    Effect.gen(function* () {
      const desired = yield* DesiredStateReader;
      const settings = yield* SettingsReader;
      const locks = yield* LockfileReader;
      const location = yield* WorkspaceLocation;
      const path = yield* Path.Path;
      const evaluation = yield* desired.evaluate();
      const bindings = retainedPackageBindings(yield* locks.lockfile);
      const selected = evaluation.graph.nodes.filter(select);
      yield* annotateWork({ "axm.work.count": selected.length });
      const documented = (yield* Effect.forEach(selected, (node) =>
        Effect.gen(function* () {
          const source = settleableSource(node);
          if (source === undefined || node.type === "mcp-server") return Option.none();
          const accepted = yield* acceptedLockedResolutionRef({
            type: node.type,
            name: node.name,
          });
          if (Option.isNone(accepted) || !refMaySettle(accepted.value)) return Option.none();
          const rowKey = Option.getOrUndefined(acceptedRowKey(node));
          const binding = bindings.find(
            (candidate) => candidate.type === node.type && candidate.key === rowKey,
          );
          if (binding === undefined) return Option.none();
          const canonical = yield* observeDesiredCanonical(node);
          if (canonical.observation.status !== "usable" || canonical.observation.path === undefined)
            return Option.none();
          return Option.some<DocumentedNode>({
            node,
            declaration: declarationFactsOf(node, source),
            accepted: accepted.value,
            canonical,
            canonicalPath: path.relative(location.baseDir, canonical.observation.path),
            packageKey: binding.packageKey,
          });
          // A node whose documents cannot be read is simply not settled; an
          // install planned for it reports the failure where it does today.
        }).pipe(Effect.orElseSucceed(() => Option.none<DocumentedNode>())),
      )).flatMap((value) => (Option.isSome(value) ? [value.value] : []));

      const settled = new Map<string, SettledInstall>();
      const record = (entry: DocumentedNode, observation: ConfiguredExtensionObservation) =>
        settled.set(settledKey(entry.node.type, entry.node.name), {
          type: entry.node.type,
          name: entry.node.name,
          acceptedRef: entry.accepted,
          acceptedContentKey: sourceRefContentKey(entry.accepted),
          declaration: entry.declaration,
          canonicalPath: entry.canonicalPath,
          scope: location.scope,
          packageKey: entry.packageKey,
          observation,
        });
      for (const entry of documented)
        if (entry.node.type === "pack") record(entry, settledPackObservation);

      const providers = yield* Effect.serviceOption(ConfiguredAgentOutcomesProvider);
      if (Option.isSome(providers))
        for (const type of nativeObservationOrder) {
          const observe = providers.value.byExtensionType[type];
          const rows = documented.filter((entry) => entry.node.type === type);
          if (observe === undefined || rows.length === 0) continue;
          // One request for every row of the type. A failed request settles
          // none of them; their installs then observe and report as today.
          const observations = yield* observe({
            readers: { settings, locks, desired },
            type,
            state: "current",
            scope: location.scope,
            agentIds: evaluation.inputs.settings.agents ?? [],
            rows: rows.map((entry) => satisfiedInstallRow(entry.node.name, entry.canonical)),
          }).pipe(Effect.option);
          if (Option.isNone(observations)) continue;
          for (const entry of rows) {
            const observation = observations.value.get(entry.node.name);
            if (nativeOutputCurrent(observation)) record(entry, observation);
          }
        }

      if (packages === "per-entry") return settled;
      // A retained package settles whole: any desired node bound to it that
      // did not settle keeps every sibling out.
      const unsettledPackages = new Set<string>();
      for (const node of evaluation.graph.nodes) {
        if (settled.has(settledKey(node.type, node.name))) continue;
        const rowKey = acceptedRowKey(node);
        if (Option.isNone(rowKey)) continue;
        for (const binding of bindings)
          if (binding.type === node.type && binding.key === rowKey.value)
            unsettledPackages.add(binding.packageKey);
      }
      return new Map(
        [...settled].filter(([, entry]) => !unsettledPackages.has(entry.packageKey)),
      ) satisfies SettledInstalls;
    }),
  ).pipe(
    Effect.orElseSucceed((): SettledInstalls => new Map()),
    (effect) => withWork("axm.observation.selected-native", effect),
  );

/**
 * Observe, in one observation, which accepted installs are settled: every
 * enabled, externally sourced desired node whose accepted resolution is not a
 * local path or workspace source, other than an MCP server, narrowed to one
 * extension type when `selection.type` names one.
 *
 * A node is settled exactly when the install preflight would find an install
 * of its accepted resolution satisfied; a retained package settles only when
 * every desired node bound to it settles, so a node whose package has a
 * sibling outside the selection does not settle. A node that cannot be
 * observed, and every node of a type whose native observer fails or is not
 * provided, is not settled; nothing is reported. The observation joins an
 * active read phase or opens its own; run it outside a document-only phase so
 * that it shares physical reads.
 */
export const observeSettledInstalls = (selection: {
  readonly type: Option.Option<ExtensionType>;
}): Effect.Effect<SettledInstalls, never, SettledInstallRequirements> =>
  observeSettled(
    (node) =>
      Option.match(selection.type, {
        onNone: () => true,
        onSome: (type) => node.type === type,
      }),
    "whole",
  );

/**
 * The settled entry that an install of `ref`, declaring `declaration` when it
 * declares one, would find satisfied: the same name and type, a declaration
 * that re-declares the recorded intent, and a ref that restores the accepted
 * resolution (content key, distribution and, for a Pack, manifest identity).
 * Reads nothing.
 */
export const settledInstallFor = (
  settled: SettledInstalls,
  args: { readonly ref: ExtensionRef; readonly declaration?: InstallDeclaration },
): Effect.Effect<Option.Option<SettledInstall>> =>
  Effect.gen(function* () {
    if (!refMaySettle(args.ref)) return Option.none();
    const entry = settled.get(settledKey(args.ref.type, extensionRefName(args.ref)));
    if (entry === undefined || !redeclaresIntent(args.declaration, entry.declaration))
      return Option.none();
    return (yield* restoresAcceptedResolution(args.ref, entry.acceptedRef))
      ? Option.some(entry)
      : Option.none();
  });

const sameDeclaration = (left: SettledDeclarationFacts, right: SettledDeclarationFacts) =>
  left.name === right.name &&
  left.declaredInSettings === right.declaredInSettings &&
  left.versionRange === right.versionRange;

/**
 * Whether every one of `settled` is still settled against the identity it was
 * observed with: observed again, in the active read phase when there is one,
 * each entry must settle with the same declaration and an accepted resolution
 * that the earlier one restores. Each entry is judged on its own; keeping its
 * retained package whole was the planning observation's decision. Any failure
 * is `false`. Shaped for `ResolveExecutionCandidateOptions.additionalFreshness`.
 */
export const settledInstallsStillCurrent = (
  settled: ReadonlyArray<SettledInstall>,
): Effect.Effect<boolean, never, SettledInstallRequirements> =>
  settled.length === 0
    ? Effect.succeed(true)
    : Effect.gen(function* () {
        const current = yield* observeSettled(
          (node) => settled.some((entry) => entry.type === node.type && entry.name === node.name),
          "per-entry",
        );
        for (const prior of settled) {
          const now = current.get(settledKey(prior.type, prior.name));
          if (
            now === undefined ||
            now.acceptedContentKey !== prior.acceptedContentKey ||
            !sameDeclaration(now.declaration, prior.declaration) ||
            !(yield* restoresAcceptedResolution(prior.acceptedRef, now.acceptedRef))
          )
            return false;
        }
        return true;
      });
