import { describe, expect, it } from "vitest";
import { readYamlEntry, setYamlScalar } from "./yaml.js";

describe("yaml utilities", () => {
  it("sets scalar values in nested entries", () => {
    const raw = ["mcp_servers:", "  context:", "    command: npx", "    enabled: true", ""].join(
      "\n",
    );

    const next = setYamlScalar(raw, ["mcp_servers", "context", "enabled"], false);

    expect(readYamlEntry(next, ["mcp_servers"], "context")).toMatchObject({
      enabled: false,
    });
  });
});
