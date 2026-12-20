import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { withoutLocalGitEnvironment } from "@agentxm/e2e-utils";

import {
  discoverExecutionBindings,
  discoverSpecifications,
  gitRefWorkspace,
  productionProjects,
  workspaceFromProjectFiles,
} from "./workspace-discovery.js";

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

const specification = (requirement: string, body = 'describe("x", () => {});'): string => `
export const specification = defineSpecification({
  requirement: "${requirement}",
  title: "Title",
  statement: "AXM shall do the thing.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption"],
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});
${body}
`;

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

describe("discoverSpecifications", () => {
  it("finds every owned specification and rejects unsanctioned owners, misplacement, and duplicates", () => {
    const root = fixture({
      "project.json": project("axm", ["role:tooling"], { sourceRoot: "scripts" }),
      "packages/core/model/project.json": project("model", ["role:contract"]),
      "packages/core/model/src/area/rule.spec.ts": specification("model/area/rule"),
      "packages/core/model/src/__fixtures__/sample.spec.ts": "not a specification",
      "packages/core/model/specifications/legacy.spec.ts": specification("model/legacy"),
      "packages/core/model/docs/misplaced.spec.ts": specification("model/misplaced"),
      "apps/cli-e2e/project.json": project("cli-e2e", ["role:e2e"]),
      "apps/cli-e2e/src/process.spec.ts": specification("cli/process/boundary"),
      "tools/support/project.json": project("support", ["role:tooling"]),
      "tools/support/src/tooling.spec.ts": specification("tooling/rule"),
      "packages/core/model/src/area/sibling.spec.ts": specification("model/area/rule"),
      "scripts/root.spec.ts": specification("scripts/root"),
    });
    const workspace = workspaceFromProjectFiles(root);
    const discovered = discoverSpecifications(workspace);
    expect(
      discovered.specifications.map((entry) => [
        entry.specification.metadata.requirement,
        entry.specification.owner,
        entry.specification.source,
      ]),
    ).toEqual([
      ["cli/process/boundary", "cli-e2e", "apps/cli-e2e/src/process.spec.ts"],
      ["model/area/rule", "model", "packages/core/model/src/area/rule.spec.ts"],
    ]);
    const messages = discovered.issues.map((issue) => `${issue.source}: ${issue.message}`);
    expect(messages).toEqual([
      expect.stringContaining(
        "packages/core/model/docs/misplaced.spec.ts: specification lives outside",
      ),
      expect.stringContaining(
        "packages/core/model/specifications/legacy.spec.ts: specification lives outside",
      ),
      expect.stringContaining(
        "packages/core/model/src/area/sibling.spec.ts: duplicate requirement identity `model/area/rule` (also declared in packages/core/model/src/area/rule.spec.ts)",
      ),
      expect.stringContaining(
        "scripts/root.spec.ts: owner project `axm` (role:tooling) may not own",
      ),
      expect.stringContaining("tools/support/src/tooling.spec.ts: owner project `support`"),
    ]);
  });
});

describe("discoverExecutionBindings", () => {
  it("reads bindings only from end-to-end projects", () => {
    const binding = `export const executionBinding = defineExecutionBinding({
      requirements: ["cli/install/realizes-direct-intent"],
      boundary: "process",
      rationale: "Observes the real process.",
    });`;
    const root = fixture({
      "apps/cli-e2e/project.json": project("cli-e2e", ["role:e2e"]),
      "apps/cli-e2e/src/install.e2e.test.ts": binding,
      "apps/cli-e2e/src/plain.e2e.test.ts": "describe('plain', () => {});",
      "packages/core/model/project.json": project("model", ["role:contract"]),
      "packages/core/model/src/not-e2e.test.ts": binding,
    });
    const discovered = discoverExecutionBindings(workspaceFromProjectFiles(root));
    expect(discovered.issues).toEqual([]);
    expect(discovered.bindings.map((entry) => entry.source)).toEqual([
      "apps/cli-e2e/src/install.e2e.test.ts",
    ]);
  });
});

describe("gitRefWorkspace", () => {
  it.effect("owns files by the nearest project.json in the committed tree", () => {
    const root = fixture({
      "project.json": project("axm", ["role:tooling"], { sourceRoot: "scripts" }),
      "apps/cli-e2e/project.json": project("cli-e2e", ["role:e2e"], {
        sourceRoot: "apps/cli-e2e/src",
      }),
      "apps/cli-e2e/src/rule.spec.ts": specification("cli/rule"),
      "packages/core/model/project.json": project("model", ["role:contract"]),
      "packages/core/model/src/rule.spec.ts": specification("model/rule"),
      "scripts/tool.ts": "",
    });
    const env = withoutLocalGitEnvironment(process.env);
    const git = (...args: string[]): string =>
      execFileSync("git", args, { cwd: root, env, encoding: "utf8" }).trim();
    git("init", "-q");
    git("add", ".");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-qm",
      "fixture",
    );
    const revision = git("rev-parse", "HEAD");
    fs.rmSync(path.join(root, "apps"), { recursive: true });
    return Effect.gen(function* () {
      const workspace = yield* gitRefWorkspace(revision, root);
      expect(workspace.describe).toBe(revision);
      expect(workspace.ownerOf("apps/cli-e2e/src/rule.spec.ts")?.name).toBe("cli-e2e");
      expect(
        discoverSpecifications(workspace).specifications.map((entry) => [
          entry.specification.metadata.requirement,
          entry.specification.owner,
        ]),
      ).toEqual([
        ["cli/rule", "cli-e2e"],
        ["model/rule", "model"],
      ]);
      expect(() => workspace.read("scripts/tool.ts")).toThrow(
        "not a project declaration or specification",
      );
    }).pipe(Effect.provide(NodeServices.layer));
  });
});
