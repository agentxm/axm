import { describe, expect, it } from "@effect/vitest";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";

import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { expectTypeOf } from "vitest";
import {
  GeneratedRegistryClient,
  RegistryRequestFailed,
  isRegistryClientError,
  mapRegistryFailure,
} from "./index.js";

const context = {
  baseUrl: "https://registry.agentxm.ai",
  networkDetail: "Failed to connect to the Registry.",
  incompatibleDetail: "The Registry response does not match the expected contract.",
  requestConstructionDetail: "Could not construct the Registry request.",
  fallbackDetail: "The Registry request failed.",
};

it("requires transport evidence and preserves the selected response tag", () => {
  const tag = "ExtensionsGet404";
  const request = HttpClientRequest.get("https://registry.example.test/missing");
  const response = HttpClientResponse.fromWeb(request, new Response(null, { status: 404 }));
  const failure: unknown = GeneratedRegistryClient.RegistryClientError(tag, {}, response);
  expect(isRegistryClientError({ _tag: tag }, tag)).toBe(false);
  expect(isRegistryClientError({ _tag: tag, request, response: null, cause: {} }, tag)).toBe(false);
  expect(isRegistryClientError(failure, "ExtensionsGetVersion404")).toBe(false);
  if (!isRegistryClientError(failure, tag)) throw new Error("Expected a generated failure");
  expectTypeOf(failure._tag).toEqualTypeOf<"ExtensionsGet404">();
  expect(failure.response.status).toBe(404);
});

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
