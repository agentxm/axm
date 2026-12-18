/**
 * Where a pack member's acquired package sits. Both the member step and the
 * pack planner report the same artifact for the same ref, so a preview and its
 * apply name one path; what an install changed about it is the reconciliation
 * recipe's classification, presented here.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  toExtensionTypePlural,
  type ExtensionType,
  type ExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions";
import { type JobStepArtifact, type ArtifactChange } from "../../operations/index.js";
import {
  acquiredExtensionDisplayPath,
  acquiredRootDisplayPath,
} from "../../workspace-state/index.js";

/** The registry directory segment a type's acquired packages live under. */
const registryPluralSegment = (type: ExtensionType): ExtensionTypePlural =>
  toExtensionTypePlural(type);

/** Workspace-relative path of a ref's acquired (or authored) package. */
export const registrySourcePath = (ref: ExtensionRef, scope: JobStepArtifact["scope"]): string =>
  ref.refType === "workspace"
    ? ref.location
    : acquiredExtensionDisplayPath(
        acquiredRootDisplayPath(scope),
        ref,
        registryPluralSegment(ref.type),
        ref.name,
      );

/**
 * The artifact one acquired pack member reports, around the classified change.
 * The version it leaves is the accepted one its planner read, stated only when
 * the change moves it.
 */
export const registrySourceArtifact = (args: {
  readonly ref: ExtensionRef;
  readonly scope: JobStepArtifact["scope"];
  readonly change: ArtifactChange;
  readonly previousVersion?: string | undefined;
}): JobStepArtifact => {
  const sourcePath = registrySourcePath(args.ref, args.scope);
  const version =
    args.ref.refType === "registry" || args.ref.refType === "workspace"
      ? args.ref.version
      : undefined;
  return {
    path: sourcePath,
    scope: args.scope,
    ...(version === undefined ? {} : { version }),
    ...(args.previousVersion === undefined || args.previousVersion === version
      ? {}
      : { previousVersion: args.previousVersion }),
    change: args.change,
    targets: [{ path: sourcePath, change: args.change }],
  };
};
