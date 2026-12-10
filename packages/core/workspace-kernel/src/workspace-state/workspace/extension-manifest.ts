import {
  loadSubagentPackage,
  type DecodedSubagentPackage,
  type SubagentContentError,
  readExtensionManifestCapture,
  type ExtensionManifest,
  type ManifestIdentity,
  type ParsedManifestSource,
  ManifestError,
} from "@agentxm/extension-content";
import type { ExtensionType, Handle } from "@agentxm/extension-model/unstable/extensions";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import { makeWorkspaceObservation, observationInputIdentity } from "../../operations/index.js";
import type { WalkedFileText } from "./materialized-tree.js";
import { readTransactionFileText } from "./transaction-file-reads.js";
import { freezeWorkspaceValue } from "../desired/freeze-value.js";

export interface WorkspaceExtensionManifest {
  readonly root: string;
  readonly manifest: ExtensionManifest;
  readonly identity: ManifestIdentity;
  readonly parsedSource?: ParsedManifestSource;
}

type ManifestCapture = Effect.Success<
  ReturnType<typeof readExtensionManifestCapture<ExtensionType>>
>;
const workspaceManifests = makeWorkspaceObservation<ManifestCapture, never>();
interface ManifestOptions {
  readonly text?: string | undefined;
  readonly defaultOwner?: Handle;
}

/** The exact text and validation outcome. Errors still carry the content that was actually read. */
export const workspaceExtensionManifestCapture = (
  root: string,
  type: ExtensionType,
  options?: ManifestOptions,
): Effect.Effect<ManifestCapture, never, FileSystem.FileSystem | Path.Path> => {
  const key = JSON.stringify([root, type, options?.defaultOwner, options?.text]);
  return workspaceManifests(
    key,
    readExtensionManifestCapture(root, type, {
      readText: readTransactionFileText,
      ...(options?.text === undefined ? {} : { text: options.text }),
      ...(options?.defaultOwner === undefined ? {} : { defaultOwner: options.defaultOwner }),
    }).pipe(Effect.map(freezeWorkspaceValue)),
  );
};

/** Decode an authored or explicitly supplied manifest under the caller's requested type. */
export const observeWorkspaceExtensionManifest = <T extends ExtensionType>(
  root: string,
  type: T,
  options?: ManifestOptions,
) =>
  workspaceExtensionManifestCapture(root, type, options).pipe(
    Effect.flatMap((capture) => Effect.fromResult(capture.result)),
    Effect.map(({ manifest, identity, source }): WorkspaceExtensionManifest =>
      Object.freeze({ root, manifest, identity, parsedSource: source }),
    ),
    Effect.filterOrFail(
      (
        capture,
      ): capture is WorkspaceExtensionManifest & {
        readonly manifest: Extract<ExtensionManifest, { readonly type: T }>;
      } => capture.manifest.type === type,
      () =>
        new ManifestError({
          code: "declared_manifest_mismatch",
          detail: "Observed manifest does not match the requested extension type.",
        }),
    ),
  );

const subagentPackages = makeWorkspaceObservation<DecodedSubagentPackage, SubagentContentError>();

/** Containment and the package grammar choose the payload before consumers select a runtime. */
export const observeWorkspaceSubagentPackage = (
  root: string,
  parsedSource?: ParsedManifestSource,
  observed?: WalkedFileText,
) =>
  subagentPackages(
    JSON.stringify([
      root,
      observationInputIdentity(parsedSource),
      observationInputIdentity(observed),
    ]),
    loadSubagentPackage(root, parsedSource, observed?.text).pipe(Effect.map(freezeWorkspaceValue)),
  );
