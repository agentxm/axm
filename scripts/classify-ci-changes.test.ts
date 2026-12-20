import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  classifyCiChanges,
  detectsReleasePreparation,
  parseChangedPaths,
  requiredCiJobs,
  selectsReleaseArtifacts,
  validateRunnerCommandFile,
} from "./classify-ci-changes.js";

const repoRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

/**
 * Project roots by placement convention: the workspace root plus `apps/<name>`,
 * `packages/<domain>/<name>` and `tools/<name>`. Paths are workspace-relative,
 * matching what `git diff --name-only` reports to the classifier.
 */
const projectRoots = (): readonly string[] => {
  const children = (parent: string) =>
    fs.existsSync(path.join(repoRoot, parent))
      ? fs
          .readdirSync(path.join(repoRoot, parent), { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => `${parent}/${entry.name}`)
      : [];

  const tiers = children("packages");
  return ["", ...children("apps"), ...children("tools"), ...tiers.flatMap(children)].filter(
    (projectRoot) => fs.existsSync(path.join(repoRoot, projectRoot, "project.json")),
  );
};

/** Every `generate*` target input and output declared by one project manifest. */
const declaredGenerationPaths = (projectRoot: string): readonly string[] => {
  const manifest: unknown = JSON.parse(
    fs.readFileSync(path.join(repoRoot, projectRoot, "project.json"), "utf8"),
  );
  if (typeof manifest !== "object" || manifest === null || !("targets" in manifest)) return [];
  const { targets } = manifest;
  if (typeof targets !== "object" || targets === null) return [];

  return Object.entries(targets)
    .filter(([name]) => name.startsWith("generate"))
    .flatMap(([, target]) => {
      if (typeof target !== "object" || target === null) return [];
      return ["inputs" in target ? target.inputs : [], "outputs" in target ? target.outputs : []]
        .flatMap((entry) => (Array.isArray(entry) ? entry : []))
        .filter((entry): entry is string => typeof entry === "string");
    })
    .map((entry) =>
      entry
        .replace("{workspaceRoot}/", "")
        .replace("{projectRoot}/", projectRoot === "" ? "" : `${projectRoot}/`)
        .replace("**/*", "SKILL.md")
        .replace("*.md", "sample.md"),
    );
};

describe("classifyCiChanges", () => {
  it.each([
    [
      "push",
      ["apps/cli/src/main.ts"],
      false,
      [
        "classify",
        "secrets",
        "commit-history",
        "specification-verdict",
        "extension-lint",
        "verify-pr-preflight",
        "verify-pr",
        "verify-e2e",
        "windows-workspace",
        "binary-smoke",
      ],
    ],
    [
      "pull_request",
      [".github/workflows/nx-cache.yml"],
      false,
      ["classify", "secrets", "commit-history", "workflow-validation"],
    ],
    [
      "push",
      ["apps/cli/src/main.ts"],
      true,
      [
        "classify",
        "secrets",
        "verify-main",
        "verify-e2e",
        "windows-workspace",
        "binary-smoke",
        "release-content",
        "npm-cohort",
      ],
    ],
  ])(
    "publishes required jobs for %s with release artifacts %s",
    (event, paths, releaseArtifacts, expected) => {
      expect(requiredCiJobs(classifyCiChanges(paths, { releaseArtifacts }), event)).toEqual(
        expected,
      );
    },
  );

  it.each([
    ["push", "refs/heads/main", "release: cli-v0.30.2", true],
    ["push", "refs/heads/main", "Improve workspace policy", false],
    ["workflow_dispatch", "refs/tags/cli-v0.30.1", "release: cli-v0.30.2", false],
  ])("selects publication artifacts for %s on %s with %s", (event, ref, subject, selected) => {
    expect(selectsReleaseArtifacts({ event, ref, subject })).toBe(selected);
  });

  it.each([
    [
      "pull_request",
      `release/${"a".repeat(40)}/cli-v0.30.2`,
      "agentxm/axm",
      "release: cli-v0.30.2",
      true,
    ],
    [
      "pull_request",
      `release/${"a".repeat(40)}/cli-v0.30.2`,
      "example/fork",
      "release: cli-v0.30.2",
      false,
    ],
  ])(
    "detects release preparation for %s with %s",
    (event, headRef, headRepository, subject, prepared) => {
      expect(
        detectsReleasePreparation({
          event,
          headRef,
          headRepository,
          repository: "agentxm/axm",
          subjects: [subject],
        }),
      ).toBe(prepared);
    },
  );

  it("falls back to full verification when no trustworthy history is available", () => {
    expect(classifyCiChanges([])).toMatchObject({ full: true });
  });

  it("treats every markdown a project declares for generation as code", () => {
    // Derived from the manifests rather than restated, so a new markdown
    // generation input outside the classifier's source prefixes fails here
    // instead of silently routing to the markdown-only lane.
    const declared = projectRoots().flatMap((projectRoot) =>
      declaredGenerationPaths(projectRoot).filter((entry) => entry.endsWith(".md")),
    );

    expect(declared).toContain("skills/axm/src/SKILL.md");
    expect(declared).toContain("README.md");
    expect(declared).toContain("specifications/catalog.md");
    for (const entry of declared) {
      expect({ entry, ...classifyCiChanges([entry]) }).toMatchObject({ entry, code: true });
    }
  });

  it.each([
    "specs/axm.system.spec.md",
    "apps/cli/specs/axm-cli.component.spec.md",
    "packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md",
    "specification/axm.system.spec-report.md",
    "specification/components/axm-cli/axm-cli.component.spec-report.md",
  ])("classifies dotspec Markdown %s as documentation only", (entry) => {
    expect(classifyCiChanges([entry])).toMatchObject({
      categories: ["documentation"],
      code: false,
      documentation: true,
      full: false,
    });
  });

  // The hosted documentation job is the only place the Markdown command
  // reference and requirement citation checks run for these paths.
  it.each([
    "CONTRIBUTING.md",
    "setup.md",
    "contributing/guides/setup.md",
    "devops/runbooks/release-cli.md",
    "docs/guides/repository-task-interface.md",
    "quality/performance.md",
  ])("requires the documentation job, not source verification, for %s", (entry) => {
    const jobs = requiredCiJobs(classifyCiChanges([entry]), "pull_request");
    expect(jobs).toContain("documentation");
    expect(jobs).not.toContain("verify-pr");
  });

  it("keeps other project Markdown beside dotspec sources as code", () => {
    expect(classifyCiChanges(["apps/cli/specs/notes.md"])).toMatchObject({ code: true });
  });

  it.each([
    "skills/example/specs/example.spec.md",
    "agent_extensions/registry.agentxm.ai/@example/skills/example/specs/example.component.spec.md",
    "packages/core/workspace-kernel/src/specs/nested.component.spec.md",
  ])("keeps %s outside the dotspec component locations as code", (entry) => {
    expect(classifyCiChanges([entry])).toMatchObject({
      code: true,
      checks: { "extension-lint": { selected: true } },
    });
  });

  it("executes all affected setup paths when the CI workflow changes", () => {
    expect(classifyCiChanges([".github/workflows/ci.yml"])).toMatchObject({ full: true });
  });

  it("takes the union for mixed documentation and runtime changes", () => {
    expect(
      classifyCiChanges(["contributing/guides/setup.md", "apps/cli/src/main.ts"]),
    ).toMatchObject({ checks: { source: { selected: true } } });
  });

  it.each([
    "apps/cli/site-content/install.ps1",
    "apps/cli-e2e/src/windows/installer-downloads.windows.e2e.test.ts",
    "apps/cli-e2e/src/test-support/powershell-installer-fixture.ts",
  ])("selects the Windows lane when %s changes", (entry) => {
    const classification = classifyCiChanges([entry]);
    expect(classification).toMatchObject({
      full: false,
      checks: { windows: { selected: true } },
    });
    expect(requiredCiJobs(classification, "pull_request")).toContain("windows-workspace");
  });

  it("uses full verification for unknown paths", () => {
    expect(classifyCiChanges(["unowned/new-input.data"])).toMatchObject({ full: true });
  });

  it("preserves deleted paths and both sides of renames", () => {
    expect(
      parseChangedPaths(
        "D\0packages/core/workspace-kernel/src/planning/removed.ts\0R100\0contributing/old.md\0apps/cli/src/new.ts\0",
      ),
    ).toEqual([
      "packages/core/workspace-kernel/src/planning/removed.ts",
      "contributing/old.md",
      "apps/cli/src/new.ts",
    ]);
  });

  it("falls back to full verification for malformed change records", () => {
    expect(classifyCiChanges(parseChangedPaths("R100\0contributing/old.md\0"))).toMatchObject({
      full: true,
    });
  });

  it("rejects command files outside the runner temporary directory", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "axm-ci-parent-"));
    const runnerTemp = path.join(parent, "runner-temp");
    const outsidePath = path.join(parent, "outside-output");
    fs.mkdirSync(runnerTemp);
    fs.writeFileSync(outsidePath, "");
    try {
      expect(() => validateRunnerCommandFile(outsidePath, runnerTemp)).toThrow(
        "GitHub command files must be contained by RUNNER_TEMP",
      );
    } finally {
      fs.rmSync(parent, { recursive: true });
    }
  });
});
