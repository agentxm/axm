/**
 * Job-step message helpers.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type { DeprecationView } from "@agentxm/extension-model/unstable/extensions/deprecation";
import { archivalWarningText } from "@agentxm/registry-client";
import type { OperationWarning } from "./plan.js";

/** Append warnings in their original order, leaving the message unchanged when there are none. */
export const appendWarningsToMessage = (
  message: string,
  warnings: ReadonlyArray<string>,
): string => (warnings.length === 0 ? message : `${message}; ${warnings.join("; ")}`);

/**
 * Render the deprecation reason, available replacement and applicable recovery guidance for one
 * extension.
 */
export const formatDeprecationWarning = (
  extensionRef: string,
  deprecation: DeprecationView,
): string => {
  const guidance = [
    `Reason: ${deprecation.reason}`,
    deprecation.message?.trim().replace(/\.$/u, ""),
    deprecation.replacement?.status === "available"
      ? `Use ${deprecation.replacement.fqn}`
      : deprecation.replacement === undefined
        ? undefined
        : deprecation.replacement.fqn === undefined
          ? "The suggested replacement is unavailable or not visible"
          : `The suggested replacement ${deprecation.replacement.fqn} is unavailable`,
  ].filter((value): value is string => value !== undefined);
  const action =
    deprecation.reason === "obsolete" ||
    (deprecation.reason === "superseded" && deprecation.replacement.status === "available")
      ? `Run axm migrate ${extensionRef} --preview to preview migration`
      : deprecation.reason === "superseded"
        ? `Inspect axm view ${extensionRef}; the replacement is unavailable`
        : `Inspect axm view ${extensionRef} and choose a successor manually`;
  return guidance.length === 0
    ? `${extensionRef} is deprecated. ${action}`
    : `${extensionRef} is deprecated: ${guidance.join(". ")}. ${action}`;
};

/** Render structured deprecation advice and leave an existing text warning unchanged. */
export const warningText = (warning: OperationWarning): string =>
  typeof warning === "string"
    ? warning
    : "archival" in warning
      ? archivalWarningText(warning.extensionRef, warning.archival)
      : formatDeprecationWarning(warning.extensionRef, warning.deprecation);
