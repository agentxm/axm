/** Compare an update selection with declared intent and the accepted package.
 * An unchanged resolution says nothing about installed bytes or agent output.
 * @experimental This API is unstable and may change without notice.
 */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { fromFileLocation } from "@agentxm/host-primitives";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { acquiredDirectoryForRef } from "../../acquisition/index.js";
import {
  acceptedResolutionRef,
  computeMaterializedTreeIntegrity,
  DesiredStateReader,
  LockfileReader,
  retainedPackageKeyForRef,
  WorkspaceLocation,
} from "../../workspace-state/index.js";
import {
  redeclaresIntent,
  restoresAcceptedResolution,
  type InstallDeclaration,
} from "./satisfied-install.js";

export interface UnchangedResolution {
  readonly ref: ExtensionRef;
  readonly name: string;
  readonly scope: WorkspaceScope;
  readonly packageKey: string;
}

/** A member supplied only by a Pack makes no direct declaration. An MCP
 * declaration names the local connection, which can differ from the package.
 * Missing evidence falls through to the planner that owns the refusal. */
export const unchangedResolution = (args: {
  readonly ref: ExtensionRef;
  readonly declaration?: InstallDeclaration;
}) =>
  Effect.gen(function* () {
    const { ref, declaration } = args;
    if (ref.refType === "workspace") return Option.none<UnchangedResolution>();
    const name = declaration?.name ?? extensionRefName(ref);
    const graph = yield* (yield* DesiredStateReader).graph();
    const node = graph.nodes.find((node) => node.type === ref.type && node.name === name);
    if (node?.source === undefined || !redeclaresIntent(declaration, node)) return Option.none();
    const accepted = yield* acceptedResolutionRef({ type: ref.type, name, desired: node });
    if (
      Option.isNone(accepted) ||
      accepted.value.refType === "workspace" ||
      ref.owner !== accepted.value.owner ||
      ref.name !== accepted.value.name ||
      !(yield* restoresAcceptedResolution(ref, accepted.value))
    )
      return Option.none();

    const packageKey = retainedPackageKeyForRef(ref);
    if (packageKey !== retainedPackageKeyForRef(accepted.value)) return Option.none();
    // A local path alone cannot establish that the selected source is unchanged.
    if (ref.refType === "local") {
      const row = yield* (yield* LockfileReader).acceptedEntry(ref.type, name);
      if (Option.isNone(row)) return Option.none();
      const source = yield* acquiredDirectoryForRef(ref, fromFileLocation(ref.location));
      if ((yield* computeMaterializedTreeIntegrity(source)) !== row.value.treeIntegrity)
        return Option.none();
    }
    const { scope } = yield* WorkspaceLocation;
    return Option.some<UnchangedResolution>({ ref, name, scope, packageKey });
  }).pipe(Effect.orElseSucceed(() => Option.none<UnchangedResolution>()));
