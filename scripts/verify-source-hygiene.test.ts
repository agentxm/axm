import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  findAxmEnvironmentContractViolations,
  findSourceHygieneViolations,
  findTestTaxonomyViolations,
  formatAxmEnvironmentContractViolation,
  formatTestTaxonomyViolation,
} from "./verify-source-hygiene-lib.js";
import { workspaceFromProjectFiles } from "./workspace-discovery.js";

const tempRoots: string[] = [];

const project = (name: string, ...tags: ReadonlyArray<string>): string =>
  JSON.stringify({ name, tags });

const rootProject = JSON.stringify({ name: "axm", tags: ["role:tooling"], sourceRoot: "scripts" });

const createRepoFixture = (files: Readonly<Record<string, Buffer | string>>): string => {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "axm-source-hygiene-"));
  tempRoots.push(repoRoot);
  for (const [relativePath, content] of Object.entries(files)) {
    const absolutePath = path.join(repoRoot, relativePath);
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    fs.writeFileSync(absolutePath, content);
  }
  return repoRoot;
};

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

describe("findSourceHygieneViolations", () => {
  it("scans only TypeScript sources under every discovered project's source root", () => {
    const repoRoot = createRepoFixture({
      "project.json": rootProject,
      "scripts/dirty.ts": Buffer.from([0x00]),
      "benchmarks/ignored.ts": Buffer.from([0x00]),
      "packages/core/workspace-kernel/project.json": project("workspace-kernel", "role:capability"),
      "packages/core/workspace-kernel/src/workspace-state/clean.ts": "export const ok = 1;\n",
      "packages/core/workspace-kernel/src/workspace-state/nested/dirty.ts": Buffer.concat([
        Buffer.from("const key = `a", "utf8"),
        Buffer.from([0x00]),
        Buffer.from("b`;\n", "utf8"),
      ]),
      "packages/core/workspace-kernel/test/ignored.ts": Buffer.from([0x00]),
      "packages/core/workspace-kernel/src/workspace-state/ignored.md": Buffer.from([0x00]),
      "tools/test-support/project.json": project("test-support", "role:tooling"),
      "tools/test-support/src/dirty.ts": Buffer.from([0x00]),
      "apps/cli/project.json": project("cli", "role:application"),
      "apps/cli/src/dirty.ts": Buffer.from([0x00]),
    });

    const violations = findSourceHygieneViolations(workspaceFromProjectFiles(repoRoot));
    expect(violations).toEqual([
      { filePath: "apps/cli/src/dirty.ts", line: 1, byte: 0 },
      {
        filePath: "packages/core/workspace-kernel/src/workspace-state/nested/dirty.ts",
        line: 1,
        byte: 0,
      },
      { filePath: "scripts/dirty.ts", line: 1, byte: 0 },
      { filePath: "tools/test-support/src/dirty.ts", line: 1, byte: 0 },
    ]);
  });
});

describe("findAxmEnvironmentContractViolations", () => {
  it("reports an unclassified production AXM environment literal", () => {
    const repoRoot = createRepoFixture({
      "apps/cli/project.json": project("cli", "type:app", "role:application"),
      "apps/cli/src/runtime.ts": 'const name = "AXM_NEW_CONTROL";\n',
      "apps/cli/help/topics/environment.md": [
        "| Variable | Classification | Details |",
        "| --- | --- | --- |",
        "",
      ].join("\n"),
    });

    expect(
      findAxmEnvironmentContractViolations(workspaceFromProjectFiles(repoRoot)).map(
        formatAxmEnvironmentContractViolation,
      ),
    ).toEqual([
      "apps/cli/src/runtime.ts:1 AXM_NEW_CONTROL: production AXM environment literal lacks a classified reference row",
    ]);
  });
});

describe("findTestTaxonomyViolations", () => {
  it("enforces the test file rules discovery relies on", () => {
    const repoRoot = createRepoFixture({
      "project.json": rootProject,
      "scripts/h.test.ts": "",
      "scripts/i.e2e.test.ts": "",
      "packages/core/demo/project.json": project("demo", "role:capability"),
      "packages/core/demo/src/b.test.ts": "",
      "packages/core/demo/src/d.windows.test.ts": "",
      "packages/core/demo/src/e.e2e.test.ts": "",
      "packages/core/demo/src/__generated__/g.test.ts": "",
      "apps/demo-e2e/project.json": project("demo-e2e", "role:e2e"),
      "apps/demo-e2e/src/f.e2e.test.ts": "",
      "apps/demo-e2e/src/g.windows.e2e.test.ts": "",
    });
    fs.symlinkSync("b.test.ts", path.join(repoRoot, "packages/core/demo/src/linked.test.ts"));
    fs.symlinkSync("src", path.join(repoRoot, "packages/core/demo/hidden"));
    fs.symlinkSync("README.md", path.join(repoRoot, "packages/core/demo/notes.md"));

    expect(
      findTestTaxonomyViolations(workspaceFromProjectFiles(repoRoot)).map(
        formatTestTaxonomyViolation,
      ),
    ).toEqual([
      "packages/core/demo/hidden: symbolic links may not hide test files",
      "packages/core/demo/src/__generated__/g.test.ts: test files never live inside __generated__/",
      "packages/core/demo/src/e.e2e.test.ts: *.e2e.test.ts lives only inside projects tagged role:e2e",
      "packages/core/demo/src/linked.test.ts: symbolic links may not hide test files",
      "scripts/i.e2e.test.ts: *.e2e.test.ts lives only inside projects tagged role:e2e",
    ]);
  });
});
