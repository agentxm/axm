import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, describe, expect, it } from "@effect/vitest";

import { productionProjects, workspaceFromProjectFiles } from "./workspace-discovery.js";

const roots: string[] = [];

const fixture = (files: Readonly<Record<string, string>>): string => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-discovery-"));
  roots.push(root);
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, content);
  }
  return root;
};

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

const project = (name: string, tags: readonly string[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ name, tags, ...extra });

describe("ownership from project files", () => {
  it("owns each file by the nearest project root and infers domain from placement", () => {
    const root = fixture({
      "project.json": project("axm", ["role:tooling"], { sourceRoot: "scripts" }),
      "scripts/tool.ts": "",
      "packages/core/model/project.json": project("model", ["role:contract"]),
      "packages/core/model/src/index.ts": "",
      "packages/supporting/client/project.json": project("client", ["role:integration"]),
      "packages/supporting/client/src/index.ts": "",
      "apps/cli/project.json": project("cli", ["role:application"]),
      "apps/cli/src/main.ts": "",
      "apps/cli-e2e/project.json": project("cli-e2e", ["role:e2e"]),
      "apps/cli-e2e/src/install.e2e.test.ts": "",
      "tools/support/project.json": project("support", ["role:tooling"]),
      "tools/support/src/index.ts": "",
      "docs/index.md": "",
    });
    const workspace = workspaceFromProjectFiles(root);
    expect(workspace.ownerOf("packages/core/model/src/index.ts")?.name).toBe("model");
    expect(workspace.ownerOf("docs/index.md")?.name).toBe("axm");
    expect(workspace.projects.find((entry) => entry.name === "model")?.tags).toEqual([
      "role:contract",
      "domain:core",
    ]);
    expect(workspace.projects.find((entry) => entry.name === "client")?.tags).toContain(
      "domain:supporting",
    );
    expect(productionProjects(workspace).map((entry) => entry.name)).toEqual([
      "cli",
      "model",
      "client",
    ]);
  });
});
