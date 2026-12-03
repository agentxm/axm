import { expect, it } from "vitest";

import { validateBundledAxmSkillContract } from "./bundled-axm-skill-contract.js";

it("rejects a bundled skill whose release stamp does not match the manifest", () => {
  const skillMd = `---
name: axm
description: AXM test skill.
metadata:
  axm.sh/cli-version: "1.2.2"
  axm.sh/cli-version-range: "1.2.2"
---

# AXM
`;
  expect(() => validateBundledAxmSkillContract("1.2.3", skillMd)).toThrow("skill-release-mismatch");
});
