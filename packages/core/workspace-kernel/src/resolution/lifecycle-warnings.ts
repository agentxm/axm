import type { OperationWarning } from "../operations/index.js";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";

/** Preserve publisher-provided text independently of each migration action. */
export const extensionRefLifecycleWarnings = (
  ref: ExtensionRef,
): ReadonlyArray<OperationWarning> =>
  ref.refType === "registry"
    ? [
        ...(ref.deprecation === undefined
          ? []
          : [
              {
                extensionRef: `${ref.owner}/${toExtensionTypePlural(ref.type)}/${ref.name}`,
                deprecation: ref.deprecation,
              },
            ]),
        ...(ref.lifecycleWarnings ?? []),
      ]
    : [];
