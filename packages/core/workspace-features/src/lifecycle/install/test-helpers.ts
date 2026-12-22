/** Install conformance rows and settings reads for this feature's own tests and specifications. */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { expect } from "@effect/vitest";

import {
  installableExtensionTypes,
  type InstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";

import { serveBareRepository } from "../../testing/git-repositories.js";
import type { LifecycleFixture } from "../testing.js";
import {
  writeLocalHookPackage,
  writeLocalKnowledgePackage,
  writeLocalRulePackage,
  writeLocalSkillPackage,
  writeLocalSubagentPackage,
} from "../../testing/local-packages.js";

/** The workspace settings document, as the product wrote it. */
export const readSettings = (workspace: LifecycleFixture): Readonly<Record<string, unknown>> => {
  const parsed: unknown = JSON.parse(workspace.readFile("axm.json"));
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Expected the workspace settings document to be an object");
  }
  return { ...parsed };
};

/**
 * Shared fixture rows for five native extension kinds. MCP connections and Packs
 * have additional lifecycle-specific fixture requirements covered by their own
 * source-package specifications.
 */
export interface LocalLifecycleRow {
  readonly label: string;
  readonly type: InstallableExtensionType;
  /** The lockfile and settings collection this type's entries live under. */
  readonly settingsKey: "skills" | "subagents" | "rules" | "hooks" | "knowledge";
  /** The type segment a fully qualified name spells for this type. */
  readonly plural: string;
  readonly writePackage: (root: string, fixture: { readonly name: string }) => string;
  /** Canonical content file inside the acquired package, relative to its root. */
  readonly canonicalFile: (name: string) => string;
  /** Product-observable realized surfaces while the extension is active. */
  readonly expectRealized: (workspace: LifecycleFixture, name: string) => void;
  /** The same surfaces after removal: no trace of the extension remains. */
  readonly expectUnrealized: (workspace: LifecycleFixture, name: string) => void;
}

const expectFileLacksMarker = (
  workspace: LifecycleFixture,
  relativePath: string,
  marker: string,
): void => {
  if (workspace.exists(relativePath)) {
    expect(workspace.readFile(relativePath)).not.toContain(marker);
  }
};

export const localLifecycleRows: ReadonlyArray<LocalLifecycleRow> = [
  {
    label: "skill",
    type: "skill",
    settingsKey: "skills",
    plural: "skills",
    writePackage: writeLocalSkillPackage,
    canonicalFile: () => "src/SKILL.md",
    expectRealized: (workspace, name) => {
      expect(workspace.readFile(`.claude/skills/${name}/SKILL.md`)).toBe(
        workspace.readFile(`agent_extensions/_local/project/vendor/${name}/src/SKILL.md`),
      );
      expect(workspace.readFile(`.agents/skills/${name}/SKILL.md`)).toBe(
        workspace.readFile(`agent_extensions/_local/project/vendor/${name}/src/SKILL.md`),
      );
    },
    expectUnrealized: (workspace, name) => {
      expect(workspace.exists(`.claude/skills/${name}`)).toBe(false);
      expect(workspace.exists(`.agents/skills/${name}`)).toBe(false);
    },
  },
  {
    label: "rule",
    type: "rule",
    settingsKey: "rules",
    plural: "rules",
    writePackage: writeLocalRulePackage,
    canonicalFile: () => "src/RULE.md",
    expectRealized: (workspace, name) => {
      const instructions = workspace.readFile("AGENTS.md");
      expect(instructions).toContain("<!-- axm:rules -->\n");
      expect(instructions).toContain(`Guidance for ${name}`);
    },
    expectUnrealized: (workspace, name) => {
      expectFileLacksMarker(workspace, "AGENTS.md", `Guidance for ${name}`);
    },
  },
  {
    label: "hook",
    type: "hook",
    settingsKey: "hooks",
    plural: "hooks",
    writePackage: writeLocalHookPackage,
    canonicalFile: () => "src/hook.sh",
    expectRealized: (workspace, name) => {
      expect(workspace.readFile(".claude/settings.json")).toContain(`/${name}/src/hook.sh`);
    },
    expectUnrealized: (workspace, name) => {
      expectFileLacksMarker(workspace, ".claude/settings.json", `/${name}/src/hook.sh`);
    },
  },
  {
    label: "knowledge",
    type: "knowledge",
    settingsKey: "knowledge",
    plural: "knowledge",
    writePackage: writeLocalKnowledgePackage,
    canonicalFile: () => "src/index.md",
    // Knowledge bundles are read from canonical content, without bundle copies
    // under these agent directories.
    expectRealized: (workspace, name) => {
      expect(entriesUnder(workspace, ".claude").filter((entry) => entry.includes(name))).toEqual(
        [],
      );
      expect(entriesUnder(workspace, ".agents").filter((entry) => entry.includes(name))).toEqual(
        [],
      );
    },
    expectUnrealized: (workspace, name) => {
      expect(entriesUnder(workspace, ".claude").filter((entry) => entry.includes(name))).toEqual(
        [],
      );
      expect(entriesUnder(workspace, ".agents").filter((entry) => entry.includes(name))).toEqual(
        [],
      );
    },
  },
  {
    label: "subagent",
    type: "subagent",
    settingsKey: "subagents",
    plural: "subagents",
    writePackage: writeLocalSubagentPackage,
    canonicalFile: (name) => `src/${name}.md`,
    expectRealized: (workspace, name) => {
      expect(workspace.readFile(`.claude/agents/${name}.md`)).toContain(`# ${name}`);
    },
    expectUnrealized: (workspace, name) => {
      expect(workspace.exists(`.claude/agents/${name}.md`)).toBe(false);
    },
  },
];

/** Workspace-relative paths under one directory, from the fixture's snapshot. */
export const entriesUnder = (
  workspace: LifecycleFixture,
  directory: string,
): ReadonlyArray<string> =>
  Object.keys(workspace.snapshot()).filter(
    (relative) => relative === directory || relative.startsWith(`${directory}/`),
  );

/** Workspace-relative path and content of everything under one directory. */
export const contentUnder = (
  workspace: LifecycleFixture,
  directory: string,
): ReadonlyArray<readonly [string, string]> =>
  Object.entries(workspace.snapshot()).filter(
    ([relative]) => relative === directory || relative.startsWith(`${directory}/`),
  );

/** Serve an immutable snapshot for the lifetime of the example, including ignored fixture files. */
export const serveGitPackages = (name: string, write: (source: string) => void) =>
  Effect.gen(function* () {
    const platform = yield* FileSystem.FileSystem;
    const root = yield* platform.makeTempDirectoryScoped({ prefix: "axm-install-git-" });
    const source = path.join(root, "source");
    fs.mkdirSync(source);
    write(source);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: source, stdio: "ignore" });
    git("init", "--initial-branch=main");
    git("add", "--force", ".");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "commit",
      "-m",
      "fixture",
    );
    return yield* Effect.acquireRelease(
      Effect.promise(() => serveBareRepository({ root, source, name })),
      (remote) => Effect.sync(remote.stop),
    );
  });

/** The same seven extension types are acquired through Git and HTTP archives. */
export const nativePackages = (layout: "shared" | "separate") => {
  const nameFor = (type: string) => (layout === "shared" ? "shared" : `native-${type}`);
  const write = (source: string) => {
    for (const row of localLifecycleRows) row.writePackage(source, { name: nameFor(row.type) });
    if (layout === "shared") {
      const root = path.join(source, "vendor/shared/src");
      // The shared Markdown also belongs to the native Knowledge corpus.
      for (const file of ["RULE.md", "shared.md", "SKILL.md"]) {
        const target = path.join(root, file);
        const body = fs.readFileSync(target, "utf8");
        fs.writeFileSync(
          target,
          body.startsWith("---\n")
            ? body.replace("---\n", "---\ntype: Reference\n")
            : `---\ntype: Reference\n---\n${body}`,
        );
      }
    }
    for (const type of ["mcp-server", "pack"] as const) {
      const name = nameFor(type);
      const root = path.join(source, "vendor", name);
      fs.mkdirSync(root, { recursive: true });
      const manifest = {
        owner: "@acme",
        type,
        name,
        version: "1.0.0",
        ...(type === "pack"
          ? { dependencies: {} }
          : {
              server: {
                name: "io.acme/shared",
                description: "Fixture",
                version: "1.0.0",
                remotes: [{ type: "streamable-http", url: "https://example.test/mcp" }],
              },
            }),
      };
      fs.writeFileSync(
        path.join(root, type === "pack" ? "pack.json" : "mcp.json"),
        JSON.stringify(manifest),
      );
    }
    for (const name of new Set(installableExtensionTypes.map(nameFor))) {
      fs.writeFileSync(
        path.join(source, "vendor", name, "companion.txt"),
        "Complete native package.\n",
      );
    }
  };
  return { nameFor, write };
};
