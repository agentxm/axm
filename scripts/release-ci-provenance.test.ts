import { describe, expect, it } from "@effect/vitest";

import { validateCiRunDetails } from "./release-ci-provenance.js";

describe("release CI producer provenance", () => {
  const sha = "a".repeat(40);
  const listedRun = {
    databaseId: 42,
    event: "workflow_dispatch",
    headSha: sha,
    number: 7,
    status: "completed",
    conclusion: "success",
    url: "https://github.com/agentxm/axm/actions/runs/42",
    workflowName: "CI - main",
  };

  it("rejects an ineligible event or mismatched producer identity", () => {
    expect(() =>
      validateCiRunDetails(
        {
          id: 42,
          event: "pull_request",
          head_sha: sha,
          path: ".github/workflows/ci.yml",
          run_attempt: 1,
          status: "completed",
          conclusion: "success",
        },
        { ...listedRun, event: "pull_request" },
      ),
    ).toThrow("not an eligible release producer");
    expect(() =>
      validateCiRunDetails(
        {
          id: 42,
          event: "workflow_dispatch",
          head_sha: "b".repeat(40),
          path: ".github/workflows/ci.yml",
          run_attempt: 1,
          status: "completed",
          conclusion: "success",
        },
        listedRun,
      ),
    ).toThrow("provenance");
  });
});
