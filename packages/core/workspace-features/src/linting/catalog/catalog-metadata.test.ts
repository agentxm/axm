import { describe, expect, it } from "vitest";

import { lintCatalogRuleMetadata } from "@agentxm/extension-content/lint";
import { allCatalogRuleMetadata } from "./index.js";

describe("executable lint catalog metadata", () => {
  it("pins the executable workspace rules and composition order to the static workspace contract", () => {
    expect(allCatalogRuleMetadata).toEqual(lintCatalogRuleMetadata);
  });
});
