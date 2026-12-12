import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureEvidenceInputs as captureInputs,
  digestFiles,
  readEvidenceRuns,
  sameEvidenceInputs,
  type EvidenceInputOptions,
  type EvidenceRun,
} from "./specification-evidence.js";

const captureEvidenceInputs = (
  root: string,
  options: Partial<EvidenceInputOptions> = {},
): ReturnType<typeof captureInputs> =>
  captureInputs(root, { runtimeOutputs: ["apps/cli/dist"], ...options });

const evidenceRun: EvidenceRun = {
  format: 3,
  suite: "extension-lifecycle",
  task: { project: "extension-lifecycle", target: "test" },
  startedAt: "2026-09-05T10:00:00Z",
  finishedAt: "2026-09-05T10:01:00Z",
  inputs: {
    sourceDigest: "source-inputs",
    runtimeDigest: "built-inputs",
    runtimeMode: "built",
    revision: "recorded-revision",
    runtimeResolved: true,
  },
  inputsStable: true,
  environment: { node: "v24.0.0", platform: "linux", architecture: "x64" },
  selection: ["packages/core/workspace-features/src/lifecycle/install/install.spec.ts"],
  complete: true,
  unhandledErrors: 0,
  files: [
    {
      source: "packages/core/workspace-features/src/lifecycle/install/install.spec.ts",
      owner: "extension-lifecycle",
      purpose: "specification",
      contentDigest: "specification-content",
      tests: 3,
      passed: 3,
      failed: 0,
      skipped: 0,
      pending: 0,
      moduleFailed: false,
      filtered: false,
    },
  ],
};

/**
 * Fixture repositories are created outside any Git hook context. Every
 * tested project reports through this package, so it carries its own filter
 * rather than depending on a test-utility project that reports through it.
 */
const withoutGitEnvironment = (): NodeJS.ProcessEnv =>
  Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));

const roots: string[] = [];
const repository = (): string => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-evidence-"));
  roots.push(root);
  const env = withoutGitEnvironment();
  execFileSync("git", ["init", "-q"], { cwd: root, env });
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--allow-empty",
      "-qm",
      "fixture",
    ],
    { cwd: root, env },
  );
  fs.writeFileSync(path.join(root, ".gitignore"), "test-results/\ndist/\n");
  return root;
};
const write = (root: string, file: string, content: string): void => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};
afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("repository execution inputs", () => {
  it("isolates fixture writes and input observations from inherited Git hook selectors", () => {
    const outer = repository();
    write(outer, "outer-input", "outside the observed repository");
    const before = captureEvidenceInputs(outer);
    const configBefore = fs.readFileSync(path.join(outer, ".git", "config"), "utf8");
    vi.stubEnv("GIT_DIR", path.join(outer, ".git"));
    vi.stubEnv("GIT_COMMON_DIR", path.join(outer, ".git"));
    vi.stubEnv("GIT_WORK_TREE", outer);
    vi.stubEnv("GIT_INDEX_FILE", path.join(outer, ".git", "index"));
    const inner = repository();
    expect(fs.existsSync(path.join(inner, ".git", "HEAD"))).toBe(true);
    write(inner, "inner-input", "the selected repository");
    const observed = captureEvidenceInputs(inner);
    expect(observed.sourceDigest).not.toBe(before.sourceDigest);
    expect(captureEvidenceInputs(outer)).toEqual(before);
    expect(fs.readFileSync(path.join(outer, ".git", "config"), "utf8")).toBe(configBefore);
    vi.unstubAllEnvs();
    expect(captureEvidenceInputs(inner)).toEqual(observed);
  });

  it("invalidates a changed source file without relying on a new commit", () => {
    const root = repository();
    const file = "packages/core/workspace-features/src/lifecycle/install/install.spec.ts";
    write(root, file, "before");
    const before = captureEvidenceInputs(root);
    write(root, file, "after");
    const after = captureEvidenceInputs(root);
    expect(after.revision).toBe(before.revision);
    expect(after.sourceDigest).not.toBe(before.sourceDigest);
  });

  it("tracks the named runtime outputs separately from source", () => {
    const root = repository();
    write(root, "apps/cli/dist/index.js", "before");
    const before = captureEvidenceInputs(root);
    write(root, "apps/cli/dist/index.js", "after");
    const after = captureEvidenceInputs(root);
    expect(after.sourceDigest).toBe(before.sourceDigest);
    expect(after.runtimeDigest).not.toBe(before.runtimeDigest);
  });

  it("never equates unresolved built inputs with fresh evidence", () => {
    const root = repository();
    for (const runtimeOutputs of [undefined, []]) {
      const inputs = captureEvidenceInputs(root, { runtimeOutputs });
      expect(inputs.runtimeResolved).toBe(false);
      expect(sameEvidenceInputs(inputs, inputs)).toBe(false);
    }
  });

  it("detects removal and symlink target changes", () => {
    const root = repository();
    write(root, "input", "bytes");
    const before = digestFiles(root, ["input"]);
    fs.rmSync(path.join(root, "input"));
    expect(digestFiles(root, ["input"])).not.toBe(before);
    fs.symlinkSync("first", path.join(root, "input"));
    const linked = digestFiles(root, ["input"]);
    fs.rmSync(path.join(root, "input"));
    fs.symlinkSync("second", path.join(root, "input"));
    expect(digestFiles(root, ["input"])).not.toBe(linked);
  });

  it("reports malformed or superseded-format evidence as an issue instead of silently adopting it", () => {
    const root = repository();
    write(root, "test-results/extension-lifecycle/evidence.json", '{"passed":true}');
    write(
      root,
      "test-results/cli/evidence.json",
      JSON.stringify({ ...evidenceRun, format: 1, files: [{ source: "x.spec.ts" }] }),
    );
    write(root, "test-results/truncated/evidence.json", "{");
    write(
      root,
      "test-results/totals/evidence.json",
      JSON.stringify({
        ...evidenceRun,
        files: evidenceRun.files.map((file) => ({ ...file, passed: 2 })),
      }),
    );
    write(root, "test-results/workspace/evidence.json", JSON.stringify(evidenceRun));
    expect(readEvidenceRuns(root)).toEqual({
      runs: [evidenceRun],
      issues: [
        "Invalid execution evidence: test-results/cli/evidence.json",
        "Invalid execution evidence: test-results/extension-lifecycle/evidence.json",
        "Invalid execution evidence: test-results/totals/evidence.json",
        "Invalid execution evidence: test-results/truncated/evidence.json",
      ],
    });
  });
});
