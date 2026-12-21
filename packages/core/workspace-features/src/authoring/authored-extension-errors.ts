/**
 * Typed failure family for authored-extension creation: create preflight, fork,
 * and native import. Fields are domain facts; the application error boundary
 * owns rendering, codes, and suggestions.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Data from "effect/Data";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import type { CreateDestinationExists } from "@agentxm/workspace-kernel/acquisition";

/** A create operation's name is already declared in workspace settings. */
export class CreateNameConfigured extends Data.TaggedError("CreateNameConfigured")<{
  readonly subject: string;
  readonly name: string;
}> {}

/** Inspecting a create destination before scaffolding failed. */
export class CreateDestinationInspectionFailed extends Data.TaggedError(
  "CreateDestinationInspectionFailed",
)<{
  readonly path: string;
  readonly cause: unknown;
}> {}

/** Fork input content or identity did not validate. */
export class ForkExtensionInvalid extends Data.TaggedError("ForkExtensionInvalid")<{
  readonly detail: string;
  readonly cause?: unknown;
}> {}

/** Fork found conflicting workspace or source state. */
export class ForkExtensionConflict extends Data.TaggedError("ForkExtensionConflict")<{
  readonly detail: string;
}> {}

/** A fork filesystem step failed. */
export class ForkExtensionFailed extends Data.TaggedError("ForkExtensionFailed")<{
  readonly detail: string;
  readonly cause: unknown;
}> {}

/** Native import does not support the requested extension type. */
export class NativeImportUnsupported extends Data.TaggedError("NativeImportUnsupported")<{
  readonly type: ExtensionType;
}> {}

export class NativeSubagentRuntimeRequired extends Data.TaggedError(
  "NativeSubagentRuntimeRequired",
)<{
  readonly sourcePath: string;
}> {}

export class NativeSubagentImportUnsupported extends Data.TaggedError(
  "NativeSubagentImportUnsupported",
)<{
  readonly agentId: string;
}> {}

/** Native import input content did not validate. */
export class NativeImportInvalid extends Data.TaggedError("NativeImportInvalid")<{
  readonly detail: string;
  readonly cause?: unknown;
}> {}

/** Native import found existing state at its target directory. */
export class NativeImportConflict extends Data.TaggedError("NativeImportConflict")<{
  readonly targetDir: string;
}> {}

/** A native-import filesystem step failed. */
export class NativeImportFailed extends Data.TaggedError("NativeImportFailed")<{
  readonly detail: string;
  readonly cause: unknown;
}> {}

/** Every failure the authored-extension creation operations construct. */
export type AuthoredExtensionError =
  | CreateDestinationExists
  | CreateNameConfigured
  | CreateDestinationInspectionFailed
  | ForkExtensionInvalid
  | ForkExtensionConflict
  | ForkExtensionFailed
  | NativeImportUnsupported
  | NativeSubagentRuntimeRequired
  | NativeSubagentImportUnsupported
  | NativeImportInvalid
  | NativeImportConflict
  | NativeImportFailed;
