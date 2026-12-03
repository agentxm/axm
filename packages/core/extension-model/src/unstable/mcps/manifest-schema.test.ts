import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MCP registry server schema mirror", () => {
  const readJson = (url: URL) => JSON.parse(readFileSync(url, "utf8"));

  it("tracks the upstream ServerDetail contract embedded in AXM manifests", () => {
    const upstream = readJson(new URL("upstream/server.schema.json", import.meta.url));
    const generated = readJson(
      new URL(
        "../../../../../../apps/cli/site-content/__generated__/schemas/mcp.schema.json",
        import.meta.url,
      ),
    );

    const upstreamServerDetail = upstream.definitions.ServerDetail;
    const mirroredServerDetail = generated.definitions.McpRegistryServerDetail;

    expect(mirroredServerDetail.required).toEqual(upstreamServerDetail.required);
    expect(Object.keys(mirroredServerDetail.properties).sort()).toEqual(
      Object.keys(upstreamServerDetail.properties).sort(),
    );
    expect(mirroredServerDetail.properties.name.pattern.replaceAll("\\/", "/")).toEqual(
      upstreamServerDetail.properties.name.pattern,
    );
    expect(generated.definitions.McpServerManifest.properties.server.$ref).toBe(
      "#/definitions/McpRegistryServerDetail",
    );
  });
});
