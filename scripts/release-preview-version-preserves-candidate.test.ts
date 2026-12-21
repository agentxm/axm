import { describe, expect, it } from "@effect/vitest";

import * as semver from "semver";

import { derivePreviewVersion } from "./release-preview-version.js";

describe("Release previews preserve the canonical candidate", () => {
  it("derives a workflow-identity preview below its stable base", () => {
    const base = "0.28.13";
    const preview = derivePreviewVersion({
      base,
      sequence: 34_707_752_347,
      shortSha: "5cd4595aa123",
    });

    expect(preview).toBe("0.28.13-preview.34707752347.5cd4595aa123");
    expect(semver.lt(preview, base)).toBe(true);
  });
});
