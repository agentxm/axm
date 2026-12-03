import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  collectCatalog,
  extractExampleSurface,
  normalizedBody,
  parseSpecificationFile,
} from "./specification-catalog-lib.js";
import { discoverSpecifications, workspaceFromProjectFiles } from "./workspace-discovery.js";

const metadataLiteral = (overrides = ""): string => `{
  requirement: "cli/install/realizes-direct-intent",
  title: "Install realizes directly desired extensions",
  statement: "When a person installs an extension directly, the workspace shall record that intent and realize it for every configured agent.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption"],
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
  ${overrides}
}`;

describe("parseSpecificationFile", () => {
  it("rejects a requirement identity that does not satisfy the shared pattern", () => {
    const parsed = parseSpecificationFile(
      `export const specification = defineSpecification(${metadataLiteral(`requirement: "Install",`)});`,
      "specifications/cli/install/a.spec.ts",
    );
    expect(parsed.specification).toBeUndefined();
    expect(parsed.issues[0]?.message).toContain("specification:");
  });
});

describe("extractExampleSurface", () => {
  it("lists titles through modifier chains and each rows in source order", () => {
    const surface = extractExampleSurface(`
      describe("Install", () => {
        it("installs", () => {});
        it.effect("installs in effect", () => {});
        it.live("installs live", () => {});
        it.effect.prop("holds for every input", { a: arb }, () => {});
        it.each([{ label: "row one", value: 1 }, { value: 2, kind: "row two" }, ["row three", 3], "row four"])(
          "accepts $label",
          () => {},
        );
        it.effect.each([{ value: "x" }] as const)("refuses $value", () => {});
        test(\`template \${name}\`, () => {});
      });
    `);
    expect(surface).toEqual([
      "describe:Install",
      "it:installs",
      "it.effect:installs in effect",
      "it.live:installs live",
      "it.effect.prop:holds for every input",
      "it.each[row]:row one",
      "it.each[row]:row two",
      "it.each[row]:row three",
      "it.each[row]:row four",
      "it.each:accepts $label",
      "it.effect.each[row]:x",
      "it.effect.each:refuses $value",
      "test:`template ${name}`",
    ]);
  });
});

describe("normalizedBody", () => {
  it("is stable across comments and formatting but not across code", () => {
    const formatted = normalizedBody(
      `// leading comment\nconst   a = 1;   /* c */ it("x", () => {\n  expect(a).toBe(1);\n});\n`,
    );
    const compact = normalizedBody(`const a=1;it("x",()=>{expect(a).toBe(1)})`);
    expect(formatted).toBe(compact);
    expect(normalizedBody(`const a=2;it("x",()=>{expect(a).toBe(1)})`)).not.toBe(compact);
  });
});

describe("collectCatalog", () => {
  let repoRoot: string;

  const project = (name: string, tags: readonly string[]): string => JSON.stringify({ name, tags });

  beforeEach(() => {
    repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "axm-spec-catalog-"));
    fs.mkdirSync(path.join(repoRoot, "specifications"), { recursive: true });
    fs.mkdirSync(path.join(repoRoot, "packages", "core", "extension-lifecycle", "src"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(repoRoot, "packages", "core", "extension-lifecycle", "project.json"),
      project("extension-lifecycle", ["role:feature"]),
    );
    fs.mkdirSync(path.join(repoRoot, "packages", "core", "extension-model", "src"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(repoRoot, "packages", "core", "extension-model", "project.json"),
      project("extension-model", ["role:contract"]),
    );
    fs.writeFileSync(
      path.join(repoRoot, "specifications", "product-goals.ts"),
      `export const productGoals = defineProductGoals({
        "safe-repetition": { outcome: "Reruns are no-ops." },
      });`,
    );
  });

  afterEach(() => {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  });

  const writeSpec = (relativePath: string, requirement: string): void => {
    const target = path.join(repoRoot, relativePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(
      target,
      `export const specification = defineSpecification(${metadataLiteral(
        `requirement: "${requirement}",`,
      )});`,
    );
  };

  const lifecycle = (name: string): string =>
    `packages/core/extension-lifecycle/src/${name}.spec.ts`;
  const model = (name: string): string => `packages/core/extension-model/src/${name}.spec.ts`;

  const collect = () => {
    const discovered = discoverSpecifications(workspaceFromProjectFiles(repoRoot));
    return collectCatalog({
      repoRoot,
      specifications: discovered.specifications.map((entry) => entry.specification),
      issues: discovered.issues,
    });
  };

  it("flags duplicate requirement identities across owners once", () => {
    writeSpec(lifecycle("a"), "cli/install/same");
    writeSpec(model("b"), "cli/install/same");
    const catalog = collect();
    expect(
      catalog.issues.filter(
        (issue) => issue.severity === "error" && issue.message.includes("duplicate requirement"),
      ),
    ).toHaveLength(1);
  });
});

/**
 * Source hygiene that survives the retirement of
 * `system/architecture/specification-folders-mirror-command-tree`
 * (see `specifications/disposition-ledger.json`): identity is no longer tied
 * to path and specifications colocate beside their owners, but discovery
 * still walks the working tree, so a symbolic link must not be able to hide a
 * specification from it or present one twice.
 */
describe("specification discovery hygiene", () => {
  const workspaceRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

  it("no tracked symbolic link stands in for authored source", () => {
    const symbolicLinks = execFileSync("git", ["ls-files", "-s"], {
      cwd: workspaceRoot,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    })
      .split("\n")
      .filter((line) => line.startsWith("120000 "))
      .map((line) => line.split("\t")[1] ?? "")
      .filter(
        (file) =>
          file.startsWith("apps/") ||
          file.startsWith("packages/") ||
          file.startsWith("tools/") ||
          file.startsWith("scripts/") ||
          file.startsWith("specifications/"),
      );
    expect(symbolicLinks).toEqual([]);
  });
});
