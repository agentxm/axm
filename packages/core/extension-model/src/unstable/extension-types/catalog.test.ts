import { describe, expect, expectTypeOf, it } from "vitest";
import * as Schema from "effect/Schema";
import { extensionTypes } from "../extensions/common.js";
import {
  EXTENSION_TYPES_BY_ID,
  ExtensionTypeCatalogSchema,
  getExtensionTypeDefinition,
  getStandardForExtensionType,
  isCatalogExtensionType,
  isLeafExtensionType,
  isSpecTracked,
  type CatalogExtensionType,
  type LeafExtensionType,
} from "./index.js";

describe("Extension catalog", () => {
  it("keeps knowledge in the registry catalog and out of agent capability slots", () => {
    const catalog = extensionTypes.filter(isCatalogExtensionType);
    const leaves = catalog.filter(isLeafExtensionType);
    expectTypeOf(catalog).toEqualTypeOf<Array<CatalogExtensionType>>();
    expectTypeOf(leaves).toEqualTypeOf<Array<LeafExtensionType>>();
    expect(catalog).toContain("knowledge");
    expect(catalog).not.toContain("pack");
    expect(leaves).toEqual(["skill", "mcp-server", "subagent", "rule", "hook"]);
    expect(isLeafExtensionType("pack")).toBe(false);
    expect(isLeafExtensionType("unknown")).toBe(false);
  });

  it("provides a definition for each registry type and distinguishes absent standards", () => {
    expect(Schema.is(ExtensionTypeCatalogSchema)(EXTENSION_TYPES_BY_ID)).toBe(true);
    for (const type of extensionTypes.filter(isCatalogExtensionType)) {
      expect(getExtensionTypeDefinition(type).id).toBe(type);
    }
    expect(getStandardForExtensionType("skill")?.id).toBe("agent-skills");
    expect(isSpecTracked("skill")).toBe(true);
    expect(getStandardForExtensionType("hook")).toBeNull();
    expect(isSpecTracked("hook")).toBe(false);
  });
});
