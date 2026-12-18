import { NativePlatformTest } from "../../locations/testing.js";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { NativeWriteAuthorityLive } from "../live.js";
import { WorkspaceReadTest } from "../../workspace-state/testing.js";
import type { ManagedOutputPath, RecordedManagedOutputRow } from "../../workspace-state/index.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { reconcileKnowledgeDiscovery, type KnowledgeDiscoveryBundle } from "./discovery.js";

const makeBundle = (
  root: string,
  owner: string,
  name: string,
  description?: string,
): KnowledgeDiscoveryBundle => {
  const sourceDir = nodePath.join(root, "agent_extensions", owner, "knowledge", name, "src");
  mkdirSync(sourceDir, { recursive: true });
  writeFileSync(nodePath.join(sourceDir, "index.md"), `# ${name}\n`);
  return { owner, name, sourceDir, ...(description === undefined ? {} : { description }) };
};

/** Rows each workspace has recorded, as the lockfile would carry them between runs. */
const rowsByRoot = new Map<string, Map<ManagedOutputPath, RecordedManagedOutputRow>>();
const rowsOf = (root: string) => {
  const rows = rowsByRoot.get(root) ?? new Map<ManagedOutputPath, RecordedManagedOutputRow>();
  rowsByRoot.set(root, rows);
  return rows;
};

const run = (
  root: string,
  bundles: ReadonlyArray<KnowledgeDiscoveryBundle>,
  options?: {
    readonly instructions?: false;
    readonly management?: boolean;
  },
) =>
  reconcileKnowledgeDiscovery({
    scopeRoot: root,
    ownerRoot: root,
    scope: "project",
    nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
    configuredAgentIds: [],
    eligible: true,
    ownership: bundles.map(({ owner, name, sourceDir }) => ({
      name,
      ref: `${owner}/knowledge/${name}`,
      root: nodePath.relative(root, nodePath.dirname(sourceDir)),
      scope: "project",
    })),
    config: { instructions: options?.instructions !== false },
    bundles,
    instructionsPath: nodePath.join(root, "AGENTS.md"),
    instructionsDeclaredPath: nodePath.join(root, "AGENTS.md"),
    recorded: rowsOf(root),
    instructionManagementEnabled: options?.management ?? true,
  }).pipe(
    Effect.tap(({ rowChanges }) =>
      Effect.sync(() => {
        for (const { path, row } of rowChanges) {
          if (row === undefined) rowsOf(root).delete(path);
          else rowsOf(root).set(path, { row, stale: false });
        }
      }),
    ),
    Effect.provide(
      NativeWriteAuthorityLive.pipe(
        Layer.provide(
          Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
        ),
        Layer.provideMerge(NativePlatformTest),
      ),
    ),
  );

describe("reconcileKnowledgeDiscovery", () => {
  it.effect("renders one deterministic, escaped Knowledge Bundles table with canonical links", () =>
    Effect.gen(function* () {
      const root = mkdtempSync(nodePath.join(tmpdir(), "axm-knowledge-table-"));
      try {
        const zeta = makeBundle(root, "@zeta", "platform", undefined);
        const acmePlatform = makeBundle(root, "@acme", "platform", "Line one\nline | two \\ ok");
        const acmeRunbook = makeBundle(root, "@acme", "runbook", "Operations");

        const first = yield* run(root, [zeta, acmeRunbook, acmePlatform]);
        const second = yield* run(root, [acmePlatform, zeta, acmeRunbook]);
        const instructions = readFileSync(nodePath.join(root, "AGENTS.md"), "utf8");

        expect(first.changed).toBe(true);
        expect(second.changed).toBe(false);
        expect(instructions).toContain("<!-- axm:knowledge -->\n## Knowledge Bundles");
        expect(instructions).toContain("<!-- /axm:knowledge -->\n");
        const routing =
          "Use `axm knowledge concepts --help` to search, read, and explore these bundles.";
        expect(instructions.split(routing)).toHaveLength(2);
        expect(instructions).toContain(`## Knowledge Bundles\n\n${routing}\n\n### @acme`);
        expect(instructions).toContain(
          "### @acme\n\n" +
            "| Bundle | Description |\n| --- | --- |\n" +
            "| [platform](agent_extensions/@acme/knowledge/platform/src/index.md) | Line one line \\| two \\\\ ok |\n" +
            "| [runbook](agent_extensions/@acme/knowledge/runbook/src/index.md) | Operations |",
        );
        expect(instructions).toContain(
          "### @zeta\n\n" +
            "| Bundle | Description |\n| --- | --- |\n" +
            "| [platform](agent_extensions/@zeta/knowledge/platform/src/index.md) | — |",
        );
        expect(instructions.indexOf("### @acme")).toBeLessThan(instructions.indexOf("### @zeta"));
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }),
  );

  it.effect("honors the Knowledge toggle while preserving unrelated instruction content", () =>
    Effect.gen(function* () {
      const root = mkdtempSync(nodePath.join(tmpdir(), "axm-knowledge-table-"));
      try {
        writeFileSync(nodePath.join(root, "AGENTS.md"), "# Team instructions\n");
        const bundle = makeBundle(root, "@acme", "platform");
        yield* run(root, [bundle]);
        yield* run(root, [bundle], { instructions: false });
        expect(readFileSync(nodePath.join(root, "AGENTS.md"), "utf8")).toBe(
          "# Team instructions\n",
        );
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }),
  );

  it.effect("does not mutate instructions when global instruction management is disabled", () =>
    Effect.gen(function* () {
      const root = mkdtempSync(nodePath.join(tmpdir(), "axm-knowledge-table-"));
      try {
        const instructions = nodePath.join(root, "AGENTS.md");
        writeFileSync(instructions, "# Hand maintained\n");
        const bundle = makeBundle(root, "@acme", "platform");
        yield* run(root, [bundle]);
        const managed = readFileSync(instructions, "utf8");

        const result = yield* run(root, [], { management: false });

        expect(result.changed).toBe(false);
        expect(readFileSync(instructions, "utf8")).toBe(managed);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }),
  );
});

describe("Knowledge link-base validation", () => {
  it.effect(
    "accepts and refuses through a symlinked scope root exactly as through its target",
    () =>
      Effect.gen(function* () {
        const base = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* base.realPath(yield* base.makeTempDirectoryScoped());
        const sourceDir = path.join(root, "knowledge/guide/src");
        yield* base.makeDirectory(sourceDir, { recursive: true });
        yield* base.writeFileString(path.join(sourceDir, "index.md"), "# Guide\n");
        yield* base.writeFileString(path.join(root, "AGENTS.md"), "# Team\n");
        const outer = yield* base.realPath(yield* base.makeTempDirectoryScoped());
        const alias = path.join(outer, "Workspace-Alias");
        yield* base.symlink(root, alias);
        const args = (configuredAgentIds: ReadonlyArray<string>) => ({
          scopeRoot: alias,
          ownerRoot: alias,
          scope: "project" as const,
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
          configuredAgentIds,
          ownership: [
            {
              name: "guide",
              ref: "@acme/knowledge/guide",
              root: "knowledge/guide",
              scope: "project" as const,
            },
          ],
          eligible: false,
          config: { instructions: true },
          bundles: [
            { owner: "@acme", name: "guide", sourceDir: path.join(alias, "knowledge/guide/src") },
          ],
          instructionsPath: path.join(alias, "AGENTS.md"),
          instructionsDeclaredPath: path.join(alias, "AGENTS.md"),
          recorded: new Map<ManagedOutputPath, RecordedManagedOutputRow>(),
          instructionManagementEnabled: true,
          dryRun: true,
        });
        const accepted = yield* reconcileKnowledgeDiscovery(
          args(["claude-code", "codex", "gemini-cli"]),
        );
        expect(accepted.changed).toBe(true);
        expect(accepted.rowChanges.map(({ path }) => path)).toEqual(["AGENTS.md"]);
        const refused = yield* reconcileKnowledgeDiscovery(args(["claude-code", "junie"])).pipe(
          Effect.flip,
        );
        expect(refused).toMatchObject({
          _tag: "ProjectionTargetUnsupported",
          detail: expect.stringContaining(path.join(alias, ".junie/AGENTS.md")),
        });
        expect(yield* base.readFileString(path.join(root, "AGENTS.md"))).toBe("# Team\n");
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NodeServices.layer)),
      ),
  );
});
