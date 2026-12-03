import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import type { CreateNodesContextV2 } from "nx/src/devkit-exports";
import { afterEach, describe, expect, it } from "vitest";

import { createNodesV2, inferDomainTag, placementTags } from "./placement-tags-plugin.js";

const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

describe("placement inference", () => {
  it("infers the domain from the tier directory and nothing for apps and tools", () => {
    expect(inferDomainTag("packages/core/extension-model")).toBe("domain:core");
    expect(inferDomainTag("packages/supporting/registry-client")).toBe("domain:supporting");
    expect(inferDomainTag("packages/generic/text-utils")).toBe("domain:generic");
    expect(inferDomainTag("apps/cli")).toBeUndefined();
  });

  it("rejects a packages/* project outside a tier and nested placements", () => {
    expect(() => inferDomainTag("packages/extension-model")).toThrow(/Unclassified placement/u);
    expect(() => inferDomainTag("packages/core/a/b")).toThrow(/Unclassified placement/u);
  });

  it("rejects an authored domain tag that conflicts with placement", () => {
    expect(() =>
      placementTags("packages/core/extension-model", ["type:lib", "domain:supporting"]),
    ).toThrow(/domain:\* is inferred from placement/u);
  });
});

describe("placement tags plugin", () => {
  it("contributes the inferred domain tag to the project graph", async () => {
    const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "axm-placement-"));
    tempRoots.push(workspaceRoot);
    const projectFile = "packages/core/extension-model/project.json";
    fs.mkdirSync(path.join(workspaceRoot, path.dirname(projectFile)), { recursive: true });
    fs.writeFileSync(
      path.join(workspaceRoot, projectFile),
      JSON.stringify({ name: "extension-model", tags: ["type:lib", "role:contract"] }),
    );
    const context: CreateNodesContextV2 = { nxJsonConfiguration: {}, workspaceRoot };
    expect(await createNodesV2[1]([projectFile], undefined, context)).toEqual([
      [projectFile, { projects: { "packages/core/extension-model": { tags: ["domain:core"] } } }],
    ]);
  });
});
