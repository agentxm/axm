import { describe, expect, it } from "@effect/vitest";

import {
  parseCiArtifacts,
  parseGitHubRuns,
  validateCiRunDetails,
  validateExactCiRunDetails,
} from "./release-ci-provenance.js";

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

  it("keeps pending runs, skips malformed entries and drops unrequested fields", () => {
    const pending = { ...listedRun, status: "queued", conclusion: null };
    expect(
      parseGitHubRuns(JSON.stringify([{ ...pending, extra: 1 }, null, {}, listedRun])),
    ).toEqual([pending, listedRun]);
    expect(() => parseGitHubRuns("{}")).toThrow("Unexpected gh run list");
  });

  it("binds exact REST details and every artifact page to the verified producer", () => {
    const run = validateExactCiRunDetails(
      {
        id: 42,
        head_sha: sha,
        event: listedRun.event,
        run_number: 7,
        status: "completed",
        conclusion: "success",
        run_attempt: 2,
        name: listedRun.workflowName,
        html_url: listedRun.url,
        path: ".github/workflows/ci.yml",
      },
      listedRun,
    );
    expect(run).toEqual({ ...listedRun, attempt: 2 });
    const metadata = { id: 5, name: "binary", digest: "sha256:" + "b".repeat(64) };
    const artifact = { ...metadata, expired: false, workflow_run: { id: 42, head_sha: sha } };
    const first = { artifacts: [artifact] };
    expect(parseCiArtifacts(first, run)).toEqual([metadata]);
    for (const mismatch of [
      { expired: true },
      { workflow_run: { id: 41, head_sha: sha } },
      { workflow_run: { id: 42, head_sha: "b".repeat(40) } },
      { digest: "other" },
    ]) {
      const second = { artifacts: [{ ...artifact, ...mismatch }] };
      expect(() => parseCiArtifacts([first, second], run)).toThrow("provenance");
    }
  });

  it("rejects an ineligible event or mismatched producer identity", () => {
    for (const event of ["pull_request", "push", "schedule"])
      expect(() =>
        validateCiRunDetails(
          {
            id: 42,
            event,
            head_sha: sha,
            path: ".github/workflows/ci.yml",
            run_attempt: 1,
            status: "completed",
            conclusion: "success",
          },
          { ...listedRun, event },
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
