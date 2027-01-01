import { describe, expect, it } from "@effect/vitest";
import { mcpRunner } from "./distribution.js";

describe("OCI image locators", () => {
  it.each([
    ["a registry port", "localhost:5000/tool", "localhost:5000/tool:1.2.3"],
    ["a long run of colons", `${":".repeat(20_000)}/tool`, `${":".repeat(20_000)}/tool:1.2.3`],
  ])("keeps %s separate from the image version", (_case, identifier, image) => {
    const result = mcpRunner({
      registryType: "oci",
      identifier,
      version: "1.2.3",
      transport: { type: "stdio" },
    });
    expect(result).toMatchObject({ _tag: "supported", afterRuntime: [image] });
  });
});
