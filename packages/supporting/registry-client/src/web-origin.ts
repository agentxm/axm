import { isLoopbackHostname } from "@agentxm/host-primitives";
import {
  isHttpRegistryEndpoint,
  parseRegistryEndpoint,
  type HttpRegistryEndpoint,
} from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { AGENTXM_REGISTRY_URL } from "@agentxm/extension-model/unstable/recommendations/agent-extensions";
import * as Result from "effect/Result";

/** The web surface paired with the selected Registry. */
export const webOriginForRegistry = (endpoint: HttpRegistryEndpoint): string => {
  const url = new URL(endpoint.href);
  if (url.origin === AGENTXM_REGISTRY_URL) {
    return "https://agentxm.ai";
  }
  if (url.origin === "https://registry-dev.agentxm.ai") {
    return "https://web-dev.agentxm.ai";
  }
  const registryPort = Number(url.port);
  if (
    isLoopbackHostname(url.hostname) &&
    Number.isInteger(registryPort) &&
    registryPort >= 4300 &&
    registryPort <= 4399
  ) {
    return `${url.protocol}//${url.hostname}:${String(registryPort - 100)}`;
  }
  return url.origin;
};

/**
 * The web surface paired with the Registry that answered a request. A request
 * URL that names no HTTP(S) Registry has none.
 */
export const webOriginForRegistryRequest = (requestUrl: string): string | undefined => {
  if (!URL.canParse(requestUrl)) return undefined;
  const endpoint = parseRegistryEndpoint(new URL(requestUrl).origin);
  return Result.isSuccess(endpoint) && isHttpRegistryEndpoint(endpoint.success)
    ? webOriginForRegistry(endpoint.success)
    : undefined;
};
