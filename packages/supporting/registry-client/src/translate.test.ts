import { describe, expect, it } from "vitest";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import { httpStatusToCategory, registryErrorToProblem } from "./translate.js";

describe("httpStatusToCategory", () => {
  it.each([
    [401, "auth"],
    [404, "not_found"],
    [409, "conflict"],
    [410, "not_found"],
    [412, "conflict"],
    [429, "rate_limit"],
    [500, "internal"],
    [503, "unavailable"],
  ])("maps HTTP %s to %s", (status, category) => {
    expect(httpStatusToCategory(status)).toBe(category);
  });
});

describe("registryErrorToProblem", () => {
  it("uses the HTTP status when the problem document disagrees and keeps the problem code", () => {
    const error = registryErrorToProblem(
      {
        title: "Advisory title",
        status: 400,
        detail: "The service is unavailable.",
        code: "service_unavailable",
      },
      HttpClientResponse.fromWeb(
        HttpClientRequest.get("https://registry.agentxm.ai/test"),
        new Response("", { status: 503 }),
      ),
    );

    expect(error.category).toBe("unavailable");
    expect(error.metadata?.response).toMatchObject({
      status: 503,
      problemCode: "service_unavailable",
    });
  });
});
