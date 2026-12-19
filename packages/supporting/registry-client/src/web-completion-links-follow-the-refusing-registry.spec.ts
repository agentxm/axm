import { describe, expect, it } from "@effect/vitest";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { defineSpecification } from "@agentxm/specification-metadata";

import { registryErrorToProblem } from "./index.js";

export const specification = defineSpecification({
  requirement: "registry-client/web-completion-links-follow-the-refusing-registry",
  title: "Web completion links follow the Registry that refused",
  statement:
    "When a Registry refuses an operation that only a browser session may perform, AXM shall link the web surface paired with that Registry, and shall link AgentXM support for a suspended identity whichever Registry refused.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "Recorded Registry refusals pass through the public failure translation; the suggested links are its whole observable result.",
  methods: ["example", "decision-table"],
  derivedFrom: ["cli/authentication/settings-links-follow-the-selected-registry"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const refusal = (registryUrl: string, code: string, details?: Readonly<Record<string, unknown>>) =>
  registryErrorToProblem(
    {
      type: "https://registry.agentxm.ai/v1/problems/forbidden",
      title: "Forbidden",
      status: 403,
      code,
      ...(details === undefined ? {} : { details }),
    },
    HttpClientResponse.fromWeb(
      HttpClientRequest.post(`${registryUrl}/v1/tokens`),
      new Response(null, { status: 403 }),
    ),
  );

describe("Web completion links", () => {
  it.each([
    ["https://registry.agentxm.ai", "https://agentxm.ai"],
    ["https://registry-dev.agentxm.ai", "https://web-dev.agentxm.ai"],
    ["http://127.0.0.1:4320", "http://127.0.0.1:4220"],
    ["https://registry.example.test", "https://registry.example.test"],
  ])("send a browser-only operation refused by %s to %s", (registryUrl, webOrigin) => {
    expect(
      refusal(registryUrl, "credential_not_admitted", { admittedCredentials: ["browser-session"] })
        .suggestions,
    ).toEqual([{ description: "Complete this one on the web.", url: webOrigin }]);
  });

  it("send a suspended identity to AgentXM support from any Registry", () => {
    expect(refusal("https://registry.example.test", "identity_suspended").suggestions).toEqual([
      {
        description: "Contact support to restore this account.",
        url: "https://agentxm.ai/support",
      },
    ]);
  });
});
