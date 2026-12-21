import { describe, expect, it } from "vitest";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import { registryErrorToProblem } from "./translate.js";

const refusal = (code: string, upgradeUrl: unknown) =>
  registryErrorToProblem(
    {
      type: "https://registry.agentxm.ai/v1/problems/forbidden",
      title: "Forbidden",
      status: 403,
      code,
      detail: "This owner's plan does not allow another private extension.",
      details: { upgradeUrl },
    },
    HttpClientResponse.fromWeb(
      HttpClientRequest.post("https://registry-dev.agentxm.ai/v1/extensions"),
      new Response(null, { status: 403 }),
    ),
  );

describe("Plan-limit recovery", () => {
  it.each(["publish_plan_limit_reached", "visibility_plan_limit_reached"])(
    "preserves the owner's plan link for %s",
    (code) => {
      const upgradeUrl = "https://web-dev.agentxm.ai/orgs/@example/settings/plan";
      expect(refusal(code, upgradeUrl).suggestions).toEqual([
        { description: "Open the owner's plan page to raise the limit.", url: upgradeUrl },
      ]);
    },
  );
  it.each([undefined, "invalid", "javascript:alert(1)"])(
    "does not offer an invalid link: %s",
    (upgradeUrl) => {
      expect(refusal("publish_plan_limit_reached", upgradeUrl).suggestions?.[0]).not.toHaveProperty(
        "url",
      );
    },
  );
});
