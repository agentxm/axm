import { describe, expect, it } from "vitest";
import * as Schema from "effect/Schema";

import {
  decideReleaseVerdict,
  ReleaseVerificationDocumentSchema,
  type ReleaseVerificationDocument,
} from "@agentxm/workspace-features/publishing";

import { paintText } from "../../screen/index.js";
import { releaseVerificationDoc } from "./view.js";

const recorded =
  "sha512-AayA7dZvjjWgu8W0ypIl6/MwRxMSqy0+JhStKyKL5L+5snqgRxPqmQ2grXeWGnNm8x2xeMIIQevwE3PAU0BgxA==";

const satisfied = { coverage: { state: "complete" }, conclusion: "satisfied" } as const;
const noExpectation = {
  coverage: { state: "not-applicable", reason: "No expected integrity was supplied." },
  conclusion: "not-applicable",
} as const;
const observed = {
  integrity: recorded,
  publisherBindingId: "hbnd_test",
  published: "2026-11-14T10:02:11Z",
  yanked: false,
};

const release = (name: string, fields: Readonly<Record<string, unknown>>) => ({
  id: `@acme/skills/${name}@1.0.0`,
  owner: "@acme",
  type: "skill",
  name,
  version: "1.0.0",
  requestRefs: ["request-1"],
  presence: satisfied,
  identity: noExpectation,
  archive: satisfied,
  ...fields,
});

const documentOf = (
  releases: ReadonlyArray<Readonly<Record<string, unknown>>>,
): ReleaseVerificationDocument => {
  const decoded = Schema.decodeUnknownSync(ReleaseVerificationDocumentSchema)({
    contract: "release-verification-v1",
    registry: {
      name: "agentxm",
      endpoint: "https://registry.agentxm.ai",
      selectedBy: "default",
    },
    selection: {
      mode: "references",
      requests: [{ id: "request-1", input: "@acme/skills/x@1.0.0" }],
    },
    releases,
    verdict: { ok: true, reasons: [] },
  });
  return { ...decoded, verdict: decideReleaseVerdict(decoded.releases) };
};

const painted = (document: ReleaseVerificationDocument) =>
  paintText(releaseVerificationDoc(document), {
    width: "unbounded",
    colors: false,
  }).join("\n");

describe("release verification human document", () => {
  it("states incomplete evidence without claiming a negative finding", () => {
    const text = painted(
      documentOf([
        release("held", {
          observed,
          archive: {
            coverage: { state: "incomplete", reasons: ["Not read."] },
            conclusion: "unknown",
            failure: { category: "forbidden", message: "Held." },
          },
        }),
      ]),
    );
    expect(text).toContain("Verification incomplete for 1 release");
  });

  it("keeps a missing version separate from releases whose applicable checks passed", () => {
    const text = painted(
      documentOf([
        release("ok", { observed }),
        release("missing", {
          presence: {
            coverage: { state: "complete" },
            conclusion: "attention-required",
            finding: "version-missing",
          },
          archive: {
            coverage: { state: "incomplete", reasons: ["Not listed."] },
            conclusion: "unknown",
          },
        }),
      ]),
    );
    expect(text).toContain("Missing version @acme/skills/missing@1.0.0");
    expect(text).toContain("1 of 2 releases passed the applicable checks");
    expect(text).toContain("Identity not assessed. No expected integrity was supplied.");
    expect(text).toContain("Confirm the requested version and registry");
  });
});
