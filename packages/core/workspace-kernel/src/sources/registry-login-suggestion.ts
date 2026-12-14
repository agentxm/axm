/**
 * Offer recovery only for Registries whose authority this invocation already observed.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import { observedRegistryCredential } from "@agentxm/registry-access/authentication";
import {
  isHttpRegistryEndpoint,
  type RegistryEndpoint,
} from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";

const LOGIN_SUGGESTION: SuggestedAction = {
  description: "Sign in to check whether the extension is private.",
  cmd: "axm login",
};

const ACCOUNT_SUGGESTION: SuggestedAction = {
  description: "See which account is signed in; a private extension needs one that can read it.",
  cmd: "axm whoami",
};

export const registryLoginSuggestions = (
  endpoints: ReadonlyArray<RegistryEndpoint>,
): Effect.Effect<ReadonlyArray<SuggestedAction>> =>
  Effect.gen(function* () {
    const observed = yield* Effect.forEach(
      endpoints.filter(isHttpRegistryEndpoint),
      observedRegistryCredential,
    );
    if (observed.length === 0 || observed.includes("unknown")) return [];
    return observed.includes("absent") ? [LOGIN_SUGGESTION] : [ACCOUNT_SUGGESTION];
  });
