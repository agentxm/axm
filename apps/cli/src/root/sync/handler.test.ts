import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach, beforeEach } from "vitest";
import { getAppError, makeWorkspaceLifecycleTestContext } from "../../test-support/test-helpers.js";
import {
  computeMaterializedTreeIntegritySync,
  computePackageContentHashSync,
  writeWorkspaceFiles,
} from "../../test-support/test-stubs.js";
import { handleSync } from "./handler.js";

const writeJson = (filePath: string, value: unknown) => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
};

const writeSettings = (baseDir: string, value: Readonly<Record<string, unknown>>) => {
  writeJson(path.join(baseDir, "axm.json"), { owner: "@acme", ...value });
};

const writeRuleExtension = (baseDir: string, name: string) => {
  const ruleDir = path.join(baseDir, "rules", name);
  writeJson(path.join(ruleDir, "rule.json"), {
    owner: "@acme",
    type: "rule",
    name,
    version: "1.0.0",
  });
  fs.mkdirSync(path.join(ruleDir, "src"), { recursive: true });
  fs.writeFileSync(path.join(ruleDir, "src", "RULE.md"), `Guidance for ${name}.`);
};

const writeLocalKnowledgePackage = (root: string, name: string, marker: string) => {
  writeJson(path.join(root, "knowledge.json"), {
    owner: "@acme",
    type: "knowledge",
    name,
    version: "1.0.0",
    format: { name: "okf", version: "0.2" },
    bundleRoot: "src",
  });
  fs.mkdirSync(path.join(root, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "src", "index.md"),
    `---\nokf_version: "0.2"\n---\n# ${marker}\n`,
  );
  fs.writeFileSync(path.join(root, "src", "concept.md"), `---\ntype: concept\n---\n# ${marker}\n`);
};

describe("root sync handler", () => {
  let tempDir: string;
  let originalCwd: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "root-sync-handler-test-"));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("refuses accepted local Knowledge whose configured source differs", () =>
    Effect.gen(function* () {
      const { provide } = makeWorkspaceLifecycleTestContext();
      writeLocalKnowledgePackage(path.join(tempDir, "locked-source"), "handbook", "Locked");
      writeLocalKnowledgePackage(path.join(tempDir, "newer-source"), "handbook", "Newer");
      writeWorkspaceFiles(path.join(tempDir, ".axm"), {
        agents: [],
        knowledge: {
          handbook: { source: "./newer-source", enabled: true },
        },
        lockfileKnowledge: {
          handbook: {
            type: "local",
            path: "locked-source",
            contentIdentity: computePackageContentHashSync(path.join(tempDir, "locked-source")),
            treeIntegrity: computeMaterializedTreeIntegritySync(
              path.join(tempDir, "locked-source"),
            ),
            installedAt: "2026-08-04T00:00:00.000Z",
            updatedAt: "2026-08-04T00:00:00.000Z",
          },
        },
      });
      const settingsBefore = fs.readFileSync(path.join(tempDir, "axm.json"), "utf8");
      const lockfileBefore = fs.readFileSync(path.join(tempDir, "axm.lock"), "utf8");

      const failure = yield* provide(handleSync({ preview: false })).pipe(
        Effect.flip,
        Effect.map(getAppError),
      );

      expect(failure.detail).toContain("configured source differs from accepted authority");
      expect(
        fs.existsSync(path.join(tempDir, "agent_extensions", "_local", "project", "locked-source")),
      ).toBe(false);
      expect(fs.readFileSync(path.join(tempDir, "axm.json"), "utf8")).toBe(settingsBefore);
      expect(fs.readFileSync(path.join(tempDir, "axm.lock"), "utf8")).toBe(lockfileBefore);
    }),
  );

  it.effect("reconciles the Rules region when instruction files are disabled", () =>
    Effect.gen(function* () {
      const { provide } = makeWorkspaceLifecycleTestContext({ machine: true });
      writeWorkspaceFiles(path.join(tempDir, ".axm"), {
        agents: [],
        rules: { style: "workspace" },
      });
      writeRuleExtension(tempDir, "style");
      writeSettings(tempDir, {
        agents: [],
        rules: { style: "workspace" },
        instructionFiles: false,
      });

      yield* provide(handleSync({ preview: false }));

      expect(fs.readFileSync(path.join(tempDir, "AGENTS.md"), "utf8")).toContain(
        "Guidance for style.",
      );
    }),
  );
});
