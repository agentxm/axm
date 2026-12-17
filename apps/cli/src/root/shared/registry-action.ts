import type { HttpRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import {
  publicRecoveryValue,
  recoveryOption,
  renderSuggestedAction,
  type CommandInvocationArgument,
} from "@agentxm/workspace-kernel/operations";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";

/** Auth actions stay on the selected, validated HTTP origin, even if defaults change. */
export const registryAction = (
  endpoint: HttpRegistryEndpoint,
  command: ReadonlyArray<string>,
  description: string,
  args: ReadonlyArray<CommandInvocationArgument> = [],
): SuggestedAction =>
  renderSuggestedAction({
    description,
    invocation: {
      command,
      arguments: [recoveryOption("--registry", publicRecoveryValue(endpoint.href)), ...args],
    },
  });
