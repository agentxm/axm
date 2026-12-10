import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "./utils.js";
import { lockfilePath, readLockfile } from "./test-support/lockfile.js";

export const executionBinding = {
  requirements: [
    "cli/knowledge/lint/reports-validation-without-mutation",
    "cli/knowledge/list/explains-instruction-entry-inclusion",
    "cli/knowledge/concepts/query/matches-lexical-query",
    "cli/knowledge/concepts/query/uses-one-text-and-filter-route",
    "cli/knowledge/concepts/query/rejects-invalid-query",
    "cli/knowledge/concepts/query/combines-typed-filters",
    "cli/knowledge/concepts/query/enumerates-selected-document-kinds",
    "cli/knowledge/concepts/query/bounds-concept-evidence",
    "cli/knowledge/concepts/get/returns-source-backed-document",
    "cli/knowledge/concepts/get/rejects-changed-revision",
    "cli/knowledge/concepts/resolve/resolves-exact-reference",
    "cli/knowledge/concepts/resolve/requires-explicit-fuzzy-resolution",
    "cli/knowledge/concepts/related/traverses-authored-links",
    "cli/knowledge/concepts/cursors-bind-query-and-corpus",
    "cli/knowledge/concepts/reads-only-enabled-selected-corpus",
    "cli/knowledge/concepts/capabilities/reports-current-corpus-identity",
    "cli/knowledge/concepts/capabilities/publishes-discovery-capabilities",
  ],
  boundary: "process",
  rationale:
    "Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.",
} as const;

const writeJson = (filePath: string, value: unknown) => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
};

const readJson = (filePath: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(filePath, "utf8"));

const createKnowledgePackage = (packageRoot: string) => {
  writeJson(path.join(packageRoot, "knowledge.json"), {
    owner: "@acme",
    type: "knowledge",
    name: "platform",
    version: "1.0.0",
    description: "Platform architecture and operational guidance.",
    format: { name: "okf", version: "0.2" },
    bundleRoot: "src",
  });
  fs.mkdirSync(path.join(packageRoot, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(packageRoot, "src", "index.md"),
    '---\nokf_version: "0.2"\n---\n# Platform knowledge\n',
  );
  fs.writeFileSync(
    path.join(packageRoot, "src", "architecture.md"),
    "---\ntype: reference\ndescription: Platform architecture\n---\n# Architecture\n",
  );
};

describe("axm knowledge lifecycle", () => {
  it("lints OKF resource paths, succeeding on warnings and failing on errors", async () => {
    const temp = createTempDir();
    try {
      const setup = await runCli(
        ["setup", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(setup.exitCode, setup.stdout + setup.stderr).toBe(0);
      const packageRoot = path.join(temp.path, "knowledge");
      createKnowledgePackage(packageRoot);
      const conceptPath = path.join(packageRoot, "src", "architecture.md");
      const original =
        "---\ntype: reference\ndescription: Architecture\ntags: [platform]\n---\n# Architecture\n";
      fs.writeFileSync(conceptPath, original);
      fs.appendFileSync(
        path.join(packageRoot, "src", "index.md"),
        "\n- [Architecture](architecture.md)\n",
      );
      const clean = await runCli(["knowledge", "lint", "--path", packageRoot, "--json"], {
        cwd: temp.path,
      });
      expect(clean.exitCode, clean.stdout + clean.stderr).toBe(0);
      expect(JSON.parse(clean.stdout)).toMatchObject({ result: { valid: true, diagnostics: [] } });
      expect(fs.readFileSync(conceptPath, "utf8")).toBe(original);
      fs.writeFileSync(
        conceptPath,
        "---\ntype: reference\ndescription: Architecture\ntags: [platform]\nresource: ./missing.txt\n---\n# Architecture\n",
      );
      const missing = await runCli(["knowledge", "lint", "--path", packageRoot, "--json"], {
        cwd: temp.path,
      });
      expect(missing.exitCode, missing.stdout + missing.stderr).toBe(0);
      expect(JSON.parse(missing.stdout)).toMatchObject({
        result: {
          diagnostics: expect.arrayContaining([
            expect.objectContaining({ code: "unresolved-resource", severity: "warning" }),
          ]),
        },
      });

      fs.writeFileSync(
        conceptPath,
        "---\ntype: reference\ndescription: Architecture\ntags: [platform]\nresource: ../outside.txt\n---\n# Architecture\n",
      );
      const escaping = await runCli(["knowledge", "lint", "--path", packageRoot], {
        cwd: temp.path,
      });
      expect(escaping.exitCode).toBe(1);
      expect(escaping.stdout + escaping.stderr).toContain("resource escapes the Knowledge bundle");
    } finally {
      temp.cleanup();
    }
  });

  it("returns source-faithful concepts and validates queries", async () => {
    const temp = createTempDir();
    try {
      const sourceRoot = path.join(temp.path, "knowledge-source");
      createKnowledgePackage(sourceRoot);
      fs.writeFileSync(path.join(sourceRoot, "src", "source.txt"), "source");
      fs.writeFileSync(
        path.join(sourceRoot, "src", "architecture.md"),
        [
          "---",
          "type: reference",
          "description: Platform architecture",
          "tags: [platform, architecture]",
          "status: stable",
          "sources:",
          "  - { resource: ./source.txt, title: Architecture source }",
          "producer:",
          "  nested: [one, true, null]",
          "---",
          "# Architecture",
          "",
          "Architecture body.",
          "",
        ].join("\n"),
      );
      const setup = await runCli(
        ["setup", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(setup.exitCode, setup.stdout + setup.stderr).toBe(0);
      const settingsPath = path.join(temp.path, "axm.json");
      writeJson(settingsPath, {
        ...readJson(settingsPath),
        agents: [],
        knowledge: { platform: { source: "./knowledge-source", enabled: true } },
      });
      const install = await runCli(["sync", "--scope", "project", "--non-interactive"], {
        cwd: temp.path,
      });
      expect(install.exitCode, install.stdout + install.stderr).toBe(0);

      const installedRoot = path.join(
        temp.path,
        "agent_extensions",
        "_local",
        "project",
        "knowledge-source",
      );
      const installedConceptPath = path.join(installedRoot, "src", "architecture.md");
      const installedConcept = fs.readFileSync(installedConceptPath, "utf8");

      const get = await runCli(
        ["knowledge", "concepts", "get", "@acme/knowledge/platform#architecture", "--json"],
        { cwd: temp.path },
      );
      expect(get.exitCode, get.stdout + get.stderr).toBe(0);
      expect(JSON.parse(get.stdout)).toMatchObject({
        ok: true,
        result: {
          outcome: "found",
          concept: {
            body: "# Architecture\n\nArchitecture body.\n",
            frontmatter: {
              type: "reference",
              description: "Platform architecture",
              tags: ["platform", "architecture"],
              status: "stable",
              sources: [{ resource: "./source.txt", title: "Architecture source" }],
              producer: { nested: ["one", true, null] },
            },
          },
        },
      });

      const raw = await runCli(
        [
          "knowledge",
          "concepts",
          "get",
          "@acme/knowledge/platform#architecture",
          "--raw",
          "--json",
        ],
        { cwd: temp.path },
      );
      expect(raw.exitCode, raw.stdout + raw.stderr).toBe(0);
      expect(JSON.parse(raw.stdout)).toMatchObject({
        mode: "query",
        outcome: "completed",
        result: { outcome: "found", concept: { raw: installedConcept } },
      });
      expect(JSON.parse(get.stdout).result.concept).not.toHaveProperty("raw");

      const search = await runCli(["knowledge", "concepts", "query", "Architecture", "--json"], {
        cwd: temp.path,
      });
      expect(search.exitCode, search.stdout + search.stderr).toBe(0);
      const searchDocument = JSON.parse(search.stdout);
      expect(searchDocument.result.items).toHaveLength(1);
      expect(searchDocument.result.items[0]).not.toHaveProperty("frontmatter");

      const invalid = await runCli(["knowledge", "concepts", "query", '""', "--json"], {
        cwd: temp.path,
      });
      expect(invalid.exitCode, invalid.stdout + invalid.stderr).toBe(9);
      expect(JSON.parse(invalid.stdout)).toMatchObject({ ok: false, code: "validation" });
    } finally {
      temp.cleanup();
    }
  }, 60_000);

  it("discovers versioned concepts through query, pagination, resolution, retrieval, and graph navigation", async () => {
    const temp = createTempDir();
    try {
      const sourceRoot = path.join(temp.path, "knowledge-source");
      createKnowledgePackage(sourceRoot);
      fs.writeFileSync(
        path.join(sourceRoot, "src", "index.md"),
        '---\nokf_version: "0.2"\n---\n# Platform\n\n[Security](security.md)\n',
      );
      fs.writeFileSync(
        path.join(sourceRoot, "src", "architecture.md"),
        [
          "---",
          "type: reference",
          "description: Platform architecture",
          "tags: [platform]",
          "status: stable",
          "audience: agents",
          "---",
          "# Architecture",
          "",
          "[Security](security.md)",
          "[Shared reference](alpha.md)",
          "",
        ].join("\n"),
      );
      fs.writeFileSync(
        path.join(sourceRoot, "src", "security.md"),
        "---\ntype: guide\ndescription: Security controls\ntags: [security]\nstatus: draft\n---\n# Security\n\nSafe \u001b[31mred\u001b[0m \u202etext.\n",
      );
      fs.writeFileSync(
        path.join(sourceRoot, "src", "deprecated.md"),
        "---\ntype: reference\ndescription: Retired guidance\nstatus: deprecated\n---\n# Deprecated\n",
      );
      fs.writeFileSync(
        path.join(sourceRoot, "src", "alpha.md"),
        "---\ntype: reference\ndescription: First shared concept\n---\n# Shared\n",
      );
      fs.writeFileSync(
        path.join(sourceRoot, "src", "beta.md"),
        "---\ntype: reference\ndescription: Second shared concept\n---\n# Shared\n",
      );

      const setup = await runCli(
        ["setup", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(setup.exitCode, setup.stdout + setup.stderr).toBe(0);
      const settingsPath = path.join(temp.path, "axm.json");
      writeJson(settingsPath, {
        ...readJson(settingsPath),
        agents: [],
        knowledge: { platform: { source: "./knowledge-source", enabled: true } },
      });
      const install = await runCli(["sync", "--scope", "project", "--non-interactive"], {
        cwd: temp.path,
      });
      expect(install.exitCode, install.stdout + install.stderr).toBe(0);

      const status = await runCli(["knowledge", "concepts", "capabilities", "--json"], {
        cwd: temp.path,
      });
      expect(status.exitCode, status.stdout + status.stderr).toBe(0);
      expect(JSON.parse(status.stdout)).toMatchObject({
        ok: true,
        result: {
          capabilities: {
            operations: ["resolve", "query", "get", "related", "capabilities"],
            strategies: ["lexical"],
            operators: ["term", "phrase", "literal", "equals", "not-equals", "contains"],
          },
        },
      });

      const firstPage = await runCli(["knowledge", "concepts", "query", "--limit", "1", "--json"], {
        cwd: temp.path,
      });
      expect(firstPage.exitCode, firstPage.stdout + firstPage.stderr).toBe(0);
      const firstDocument = JSON.parse(firstPage.stdout);
      expect(firstDocument.result).toMatchObject({ count: 4, hasMore: true });
      expect(firstDocument.result.items).toHaveLength(1);
      expect(firstDocument.result.items[0].kind).toBe("concept");

      const secondPage = await runCli(
        [
          "knowledge",
          "concepts",
          "query",
          "--limit",
          "1",
          "--cursor",
          firstDocument.result.cursor,
          "--json",
        ],
        { cwd: temp.path },
      );
      expect(secondPage.exitCode, secondPage.stdout + secondPage.stderr).toBe(0);
      const secondDocument = JSON.parse(secondPage.stdout);
      expect(secondDocument.result.items[0].ref).not.toEqual(firstDocument.result.items[0].ref);

      const filtered = await runCli(
        ["knowledge", "concepts", "query", "--property", "/audience=agents", "--json"],
        { cwd: temp.path },
      );
      expect(filtered.exitCode, filtered.stdout + filtered.stderr).toBe(0);
      expect(JSON.parse(filtered.stdout)).toMatchObject({ ok: true, result: { count: 1 } });

      const reserved = await runCli(
        ["knowledge", "concepts", "query", "--kind", "index", "--json"],
        { cwd: temp.path },
      );
      expect(JSON.parse(reserved.stdout)).toMatchObject({
        ok: true,
        result: { count: 1, items: [{ kind: "index" }] },
      });
      const resolved = await runCli(
        ["knowledge", "concepts", "resolve", "@acme/knowledge/platform#architecture", "--json"],
        { cwd: temp.path },
      );
      expect(resolved.exitCode, resolved.stdout + resolved.stderr).toBe(0);
      expect(JSON.parse(resolved.stdout)).toMatchObject({
        ok: true,
        result: { outcome: "resolved", candidate: { ref: { conceptId: "architecture" } } },
      });
      const noImplicitFuzzy = await runCli(
        ["knowledge", "concepts", "resolve", "Shared", "--json"],
        { cwd: temp.path },
      );
      expect(noImplicitFuzzy.exitCode).toBe(3);
      const fuzzy = await runCli(
        ["knowledge", "concepts", "resolve", "Shared", "--fuzzy", "--json"],
        { cwd: temp.path },
      );
      expect(fuzzy.exitCode, fuzzy.stdout + fuzzy.stderr).toBe(6);
      expect(JSON.parse(fuzzy.stdout)).toMatchObject({
        result: {
          outcome: "ambiguous",
          candidates: expect.arrayContaining([
            expect.objectContaining({ ref: expect.objectContaining({ conceptId: "alpha" }) }),
            expect.objectContaining({ ref: expect.objectContaining({ conceptId: "beta" }) }),
          ]),
        },
      });
      const related = await runCli(
        ["knowledge", "concepts", "related", "@acme/knowledge/platform#security", "--json"],
        { cwd: temp.path },
      );
      expect(related.exitCode, related.stdout + related.stderr).toBe(0);
      expect(JSON.parse(related.stdout)).toMatchObject({
        result: {
          count: 1,
          includesIndexBacklinks: false,
          items: [{ relation: "backlink", evidence: { sourceRelativePath: "architecture.md" } }],
        },
      });
      const deep = await runCli(
        [
          "knowledge",
          "concepts",
          "related",
          "@acme/knowledge/platform#security",
          "--depth",
          "2",
          "--include-index-backlinks",
          "--json",
        ],
        { cwd: temp.path },
      );
      expect(deep.exitCode, deep.stdout + deep.stderr).toBe(0);
      expect(JSON.parse(deep.stdout)).toMatchObject({
        result: {
          includesIndexBacklinks: true,
          items: expect.arrayContaining([
            expect.objectContaining({
              depth: 1,
              relation: "backlink",
              ref: expect.objectContaining({ conceptId: "index" }),
            }),
            expect.objectContaining({
              depth: 2,
              ref: expect.objectContaining({ conceptId: "alpha" }),
            }),
          ]),
        },
      });
      const get = await runCli(
        ["knowledge", "concepts", "get", "@acme/knowledge/platform#architecture", "--json"],
        { cwd: temp.path },
      );
      const revision = JSON.parse(get.stdout).result.concept.ref.contentRevision;
      fs.appendFileSync(path.join(sourceRoot, "src", "architecture.md"), "\nChanged.\n");
      const updateRevision = await runCli(["knowledge", "update", "--non-interactive"], {
        cwd: temp.path,
      });
      expect(updateRevision.exitCode, updateRevision.stdout + updateRevision.stderr).toBe(0);
      const guarded = await runCli(
        [
          "knowledge",
          "concepts",
          "get",
          "@acme/knowledge/platform#architecture",
          "--if-revision",
          revision,
          "--json",
        ],
        { cwd: temp.path },
      );
      expect(guarded.exitCode).toBe(6);
      expect(JSON.parse(guarded.stdout)).toMatchObject({
        ok: false,
        result: { outcome: "failed", reason: "revision-changed" },
      });
      const expiredCursor = await runCli(
        [
          "knowledge",
          "concepts",
          "query",
          "--limit",
          "1",
          "--cursor",
          firstDocument.result.cursor,
          "--json",
        ],
        { cwd: temp.path },
      );
      expect(expiredCursor.exitCode).toBe(6);
      expect(JSON.parse(expiredCursor.stdout)).toMatchObject({
        ok: false,
        result: { outcome: "failed", reason: "cursor-expired" },
      });
    } finally {
      temp.cleanup();
    }
  }, 120_000);

  it("converges configured local Knowledge through sync, update, instruction exclusion, and uninstall", async () => {
    const temp = createTempDir();

    try {
      const sourceRoot = path.join(temp.path, "knowledge-source");
      createKnowledgePackage(sourceRoot);
      await runCli(
        ["setup", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
        { cwd: temp.path },
      );

      const settingsPath = path.join(temp.path, "axm.json");
      writeJson(settingsPath, {
        ...readJson(settingsPath),
        agents: [],
        knowledge: {
          platform: { source: "./knowledge-source", enabled: true },
        },
      });

      const install = await runCli(["sync", "--scope", "project", "--non-interactive"], {
        cwd: temp.path,
      });
      expect(install.exitCode, install.stdout + install.stderr).toBe(0);

      const canonical = path.join(
        temp.path,
        "agent_extensions",
        "_local",
        "project",
        "knowledge-source",
      );
      expect(fs.existsSync(path.join(canonical, "src", "architecture.md"))).toBe(true);
      expect(readLockfile(lockfilePath(temp.path)).knowledge?.["platform"]).toMatchObject({
        package: expect.any(String),
      });
      expect(fs.readFileSync(path.join(temp.path, "AGENTS.md"), "utf8")).toContain(
        "[platform](agent_extensions/_local/project/knowledge-source/src/index.md)",
      );

      fs.writeFileSync(
        path.join(sourceRoot, "src", "architecture.md"),
        "---\ntype: reference\ndescription: Updated platform architecture\n---\n# Updated architecture\n",
      );
      const update = await runCli(["knowledge", "update", "--non-interactive"], {
        cwd: temp.path,
      });
      expect(update.exitCode, update.stdout + update.stderr).toBe(0);
      expect(fs.readFileSync(path.join(canonical, "src", "architecture.md"), "utf8")).toContain(
        "Updated architecture",
      );

      writeJson(settingsPath, {
        ...readJson(settingsPath),
        knowledge: {
          platform: {
            source: "./knowledge-source",
            instructionEntry: false,
          },
        },
      });
      const excludeOverride = await runCli(["sync", "--non-interactive"], { cwd: temp.path });
      expect(excludeOverride.exitCode, excludeOverride.stdout + excludeOverride.stderr).toBe(0);
      expect(fs.readFileSync(path.join(temp.path, "AGENTS.md"), "utf8")).not.toContain(
        "[platform]",
      );
      const list = await runCli(["knowledge", "list", "--json"], { cwd: temp.path });
      expect(list.exitCode, list.stdout + list.stderr).toBe(0);
      expect(JSON.parse(list.stdout)).toMatchObject({
        result: {
          items: [
            {
              name: "platform",
              instructionEntry: { included: false, reason: "workspace-excluded" },
            },
          ],
        },
      });
      // Discovery reads the enabled bundle regardless of its instruction entry.
      const searchWhileExcluded = await runCli(["knowledge", "concepts", "query", "architecture"], {
        cwd: temp.path,
      });
      expect(searchWhileExcluded.exitCode).toBe(0);
      expect(searchWhileExcluded.stdout).toContain("Updated architecture");

      const uninstall = await runCli(["knowledge", "uninstall", "platform", "--non-interactive"], {
        cwd: temp.path,
      });
      expect(uninstall.exitCode).toBe(0);
      expect(fs.existsSync(canonical)).toBe(false);
    } finally {
      temp.cleanup();
    }
  }, 120_000);
});
