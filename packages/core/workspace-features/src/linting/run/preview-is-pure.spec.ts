import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { makeRecordingFileSystem } from "@agentxm/test-support";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { RegistryClientFactory } from "@agentxm/registry-client";

import { LintWorkspace } from "../index.js";
import { lintServices, projectSelection } from "../test-helpers.js";
import { makeOfficialAxmSkillWorkspace } from "../testing.js";

export const specification = defineSpecification({
  requirement: "cli/lint/preview-is-pure",
  title: "Lint fix preview describes offline normalization without applying it",
  statement:
    "When lint runs with --fix --preview, it shall report eligible instruction-alias normalization without changing workspace state or accessing a registry, and applying the same local state shall normalize those aliases without performing general workspace reconciliation.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics", "workspace-intent-fidelity"],
  boundaryRationale:
    "Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["cli/lint/fix-repairs-only-determined-state"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Lint normalization preview", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "probes only enabled instructions before sharing lint inputs and observes a later disabled configuration",
    () => {
      const workspace = makeOfficialAxmSkillWorkspace("official-compatible", {
        settings: {
          agents: ["claude-code"],
          instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: false },
        },
        files: { "AGENTS.md": "# Project\n", ".claude/settings.json": "{}" },
      });
      cleanups.push(workspace.cleanup);
      const selection = projectSelection(workspace, true);
      return Effect.gen(function* () {
        const { fileSystem, recording } = makeRecordingFileSystem(yield* FileSystem.FileSystem);
        return yield* Effect.gen(function* () {
          const preview = LintWorkspace.fix(selection, { strict: false, preview: true });
          recording.reset();
          const enabled = yield* preview;
          expect(enabled.document.normalization?.changes).toContainEqual({
            path: workspace.root + "/CLAUDE.md",
            change: "created",
          });
          const reads = () => [
            recording.contentReads(workspace.root + "/axm.lock"),
            recording.contentReads(workspace.root + "/.claude/settings.json"),
          ];
          const probes = () =>
            recording
              .calls({ method: "symlink" })
              .filter((c) => c.path.includes(".axm-instructions-symlink-probe-")).length;
          const rootListings = () => {
            const calls = recording.calls();
            const firstLock = calls.findIndex(
              (c) => c.path === workspace.root + "/axm.lock" && c.method === "readFile",
            );
            expect(firstLock).toBeGreaterThanOrEqual(0);
            return calls
              .slice(firstLock + 1)
              .filter(
                (c) =>
                  c.path === workspace.root &&
                  (c.method === "readDirectory" || c.method === "readDirectoryEntries"),
              )
              .map((c) => c.method);
          };
          expect(probes()).toBe(1);
          expect(reads()).toEqual([1, 1]);
          expect(rootListings()).toEqual(["readDirectoryEntries"]);
          workspace.writeSettings({ agents: ["claude-code"], instructionFiles: false });
          recording.reset();
          const disabled = yield* preview;
          expect(disabled.document.normalization?.changes).toEqual([]);
          expect(probes()).toBe(0);
          expect(reads()).toEqual([1, 1]);
          expect(rootListings()).toEqual(["readDirectory"]);
          expect(workspace.exists("CLAUDE.md")).toBe(false);
        }).pipe(Effect.provide(lintServices(workspace, fileSystem)));
      }).pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect(
    "reports the missing alias, preserves every file, then applies only normalization",
    () => {
      const workspace = makeOfficialAxmSkillWorkspace("official-compatible", {
        settings: {
          instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: false },
        },
        files: { "AGENTS.md": "# Workspace\n", "unrelated.txt": "Preserve me\n" },
      });
      cleanups.push(workspace.cleanup);
      const before = workspace.snapshot();
      const settingsBefore = workspace.readFile("axm.json");
      const selection = projectSelection(workspace, true);
      const noRegistryAccess = {
        authorityContext: () => Effect.die("Unexpected Registry authority lookup"),
        withReadPhase: <A, E, R>(effect: Effect.Effect<A, E, R>) => effect,
        invalidateReadPhase: Effect.void,
        observeReadySelections: () => Effect.void,
        resumeReadPhase: Effect.void,
        forEndpoint: () => Effect.die("Lint normalization accessed a registry"),
        lifecycle: () => Effect.die("Lint normalization managed a registry"),
        wire: () => Effect.die("Lint normalization authenticated with a registry"),
      };
      return Effect.gen(function* () {
        const preview = yield* LintWorkspace.fix(selection, { strict: false, preview: true });
        expect(workspace.snapshot()).toEqual(before);
        expect(preview.document.repaired).toEqual([]);
        expect(preview.document.normalization).toMatchObject({
          mode: "preview",
          changes: expect.arrayContaining([
            { path: `${workspace.root}/CLAUDE.md`, change: "created" },
          ]),
        });
        expect(workspace.exists("CLAUDE.md")).toBe(false);

        const applied = yield* LintWorkspace.fix(selection, { strict: false });
        expect(workspace.exists("CLAUDE.md")).toBe(true);
        expect(workspace.readFile("CLAUDE.md")).toBe("# Workspace\n");
        expect(workspace.readFile("unrelated.txt")).toBe("Preserve me\n");
        expect(workspace.readFile("axm.json")).toBe(settingsBefore);
        expect(applied.document.normalization).toBeUndefined();
        expect(applied.document.repaired.length).toBeGreaterThan(0);
      }).pipe(
        Effect.provideService(RegistryClientFactory, noRegistryAccess),
        Effect.provide(lintServices(workspace)),
      );
    },
  );
});
