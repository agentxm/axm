import { archivalWarningText } from "@agentxm/registry-client";
import type { OperationWarning } from "../operations/index.js";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";

/** Preserve publisher-provided text independently of each migration action. */
export const extensionRefLifecycleWarnings = (
  ref: ExtensionRef,
): ReadonlyArray<OperationWarning> => {
  if (ref.refType !== "registry") return [];
  const extensionRef = `${ref.owner}/${toExtensionTypePlural(ref.type)}/${ref.name}`;
  const archive =
    ref.archival === undefined ? undefined : archivalWarningText(extensionRef, ref.archival);
  return [
    ...(ref.deprecation === undefined ? [] : [{ extensionRef, deprecation: ref.deprecation }]),
    ...(ref.archival === undefined ? [] : [{ extensionRef, archival: ref.archival }]),
    ...(ref.lifecycleWarnings ?? []).filter((warning) => warning !== archive),
  ];
};
