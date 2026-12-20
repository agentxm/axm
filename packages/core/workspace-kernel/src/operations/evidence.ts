/**
 * Evidence an operation carries from resolution into its plan and its
 * resolution: the minimum-release-age holdback and bypass records, and the
 * package sources a step proposes to accept.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type { ReleaseAgeException } from "@agentxm/extension-model/unstable/extensions/release-age";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";

export interface ReleaseAgeRecordBase {
  readonly reason: "minimum-release-age";
  readonly target: string;
  readonly dependencyPath: ReadonlyArray<string>;
  readonly requestedRange?: string;
  readonly currentVersion?: string;
  readonly selectedVersion?: string;
  readonly candidateVersion: string;
  readonly publishedAt: string;
  readonly eligibleAt: string;
  readonly minimumReleaseAgeSeconds: number;
}

export type ReleaseAgeHoldbackRecord = ReleaseAgeRecordBase;

export type ReleaseAgeBypassRecord = ReleaseAgeRecordBase &
  ReleaseAgeException & {
    /** Private source identity. A public name alone cannot identify an accepted release. */
    readonly packageKey: string;
    /** Populated during preparation with the units proposing this new resolution. */
    readonly proposedBy: ReadonlyArray<string>;
  };

export type ReleaseAgeRecord = ReleaseAgeHoldbackRecord | ReleaseAgeBypassRecord;

export interface ReleaseAgeOperationEvidence {
  readonly evaluatedAt: string;
  readonly holdbacks: ReadonlyArray<ReleaseAgeHoldbackRecord>;
  readonly bypasses: ReadonlyArray<ReleaseAgeBypassRecord>;
}

/**
 * A selected package and its configured name, even when the accepted tree
 * already supplies the bytes. Registry access and execution consent depend
 * on what the step exposes, independently of this acquisition decision.
 */
export interface PlannedPackageSource {
  readonly ref: ExtensionRef;
  readonly target: string;
  readonly acquire: boolean;
}

/** Bind the configured name once. An MCP alias can differ from the package name. */
export const plannedPackageSource = (
  ref: ExtensionRef,
  options?: { readonly target?: string; readonly acquire?: boolean },
): PlannedPackageSource => ({
  ref,
  target: options?.target ?? extensionRefName(ref),
  acquire: ref.refType !== "workspace" && (options?.acquire ?? true),
});
