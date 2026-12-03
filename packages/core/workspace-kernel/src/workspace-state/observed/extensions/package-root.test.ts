import { describe, expect, it } from "@effect/vitest";

import { canonicalAxmPackageRoot } from "./package-root.js";

describe("canonicalAxmPackageRoot", () => {
  it("resolves the current package/src canonical layout", () => {
    const contentLocation = "/ws/agent_extensions/@agentxm/skills/axm/src";

    expect(
      canonicalAxmPackageRoot({
        origin: "canonical-axm",
        pathSegments: contentLocation.split("/"),
        contentLocation,
      }),
    ).toBe("/ws/agent_extensions/@agentxm/skills/axm");
  });
});
