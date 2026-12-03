import { describe, expect, it } from "@effect/vitest";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";

import { RegistryRequestFailed } from "./errors.js";
import { mapRegistryFailure } from "./failure-mapping.js";

const context = {
  baseUrl: "https://registry.agentxm.ai",
  networkDetail: "Failed to connect to the Registry.",
  incompatibleDetail: "The Registry response does not match the expected contract.",
  requestConstructionDetail: "Could not construct the Registry request.",
  fallbackDetail: "The Registry request failed.",
};

describe("mapRegistryFailure", () => {
  it("hands on the typed failure a transport layer settled on, unchanged", () => {
    const request = HttpClientRequest.get("https://registry.agentxm.ai/test");
    const settled = new RegistryRequestFailed({
      category: "auth",
      detail: "Your session could not be renewed: Could not lock the session for refresh",
    });
    const cause = new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({ request, cause: settled }),
    });

    // The layer that presents a credential knows why the request never left;
    // calling that a network failure would send a person to check a connection
    // that is fine.
    expect(mapRegistryFailure(cause, context)).toBe(settled);
  });
});
