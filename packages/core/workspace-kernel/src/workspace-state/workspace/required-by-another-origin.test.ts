import { describe, expect, it } from "@effect/vitest";

import { isRequiredByAnotherOrigin, type DesiredExtensionOrigin } from "./desired-state-graph.js";

const packOrigin = (pack: string): DesiredExtensionOrigin => ({
  type: "pack",
  pack: { authority: "registry", fqn: pack },
  manifestPath: `agent_extensions/${pack}/pack.json`,
  source: "@acme/skills/review",
  constraint: "^1.0.0",
  enabled: true,
});

const directOrigin: DesiredExtensionOrigin = {
  type: "settings",
  localName: "review",
  source: "@acme/skills/review",
  enabled: true,
};

describe("isRequiredByAnotherOrigin", () => {
  it("answers yes for a direct declaration or another Pack", () => {
    expect(
      isRequiredByAnotherOrigin({ origins: [packOrigin("@acme/packs/tools"), directOrigin] }, [
        "@acme/packs/tools",
      ]),
    ).toBe(true);
    expect(
      isRequiredByAnotherOrigin(
        { origins: [packOrigin("@acme/packs/tools"), packOrigin("@acme/packs/extras")] },
        ["@acme/packs/tools"],
      ),
    ).toBe(true);
  });
});
