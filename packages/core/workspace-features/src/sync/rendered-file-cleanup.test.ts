import * as fs from "node:fs";
import { NativeWriteAuthorityPermissive } from "@agentxm/workspace-kernel/agent-adapters/testing";
import * as os from "node:os";
import * as path from "node:path";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { resolveNativeReferent } from "@agentxm/workspace-kernel/locations";

import { WorkspaceTransactionScopeTest } from "@agentxm/workspace-kernel/settlement/testing";
import * as Cause from "effect/Cause";
import * as Deferred from "effect/Deferred";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import {
  CodingAgentRepository,
  projectionOutputDigest,
  WorkspaceInvariantFacts,
  type CodingAgentRepositoryService,
  type AgentOutputAuthority,
} from "@agentxm/workspace-kernel/projection";
import { runWorkspaceTransaction } from "@agentxm/workspace-kernel/settlement/testing";
import {
  LOCKFILE_VERSION,
  ProjectionUnitPathSchema,
  type Lockfile,
} from "@agentxm/workspace-kernel/workspace-state";

import { codingAgentForId } from "@agentxm/workspace-kernel/agent-adapters";
import { WorkspaceReadTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import {
  reconcileAgentOutputs,
  prepareUninstallArtifact,
} from "@agentxm/workspace-kernel/reconciliation";

/** A lockfile recording AXM's last write of each Subagent file. */
const recordedSubagents = (rows: Readonly<Record<string, string>>): Effect.Effect<Lockfile> =>
  Effect.gen(function* () {
    return {
      lockfileVersion: LOCKFILE_VERSION,
      skills: {},
      projections: {
        subagents: {
          contract: 1,
          units: Object.fromEntries(
            yield* Effect.forEach(Object.entries(rows), ([unit, bytes]) =>
              Effect.gen(function* () {
                return [
                  ProjectionUnitPathSchema.make(unit),
                  { output: yield* projectionOutputDigest(bytes) },
                ] as const;
              }),
            ),
          ),
        },
      },
    };
  });

const outputAuthority = (overrides: Partial<AgentOutputAuthority>): AgentOutputAuthority => ({
  expectedRegions: { rule: [], knowledge: [] },
  expectedHooks: [],
  declaredMcpNames: new Set([]),
  expectedSkillSources: {},
  expectedSubagentNames: new Set<string>(),
  ...overrides,
});

const expectedNames = (overrides?: { readonly skill?: ReadonlyArray<string> }) => ({
  skill: new Set(overrides?.skill ?? []),
  subagent: new Set<string>(),
  "mcp-server": new Set<string>(),
  hook: new Set<string>(),
});

describe("cleanupManagedArtifactsForRemovedAgents", () => {
  it.effect("restores the owned skill link when interrupted after native cleanup", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const tempDir = yield* fileSystem
        .makeTempDirectoryScoped({ prefix: "axm-cleanup-interrupt-" })
        .pipe(Effect.flatMap(resolveNativeReferent));
      const workspaceDir = path.join(tempDir, ".axm");
      const source = path.join(tempDir, "source", "review");
      const parent = path.join(tempDir, ".cursor", "skills");
      const target = path.join(parent, "review");
      yield* fileSystem.makeDirectory(workspaceDir);
      yield* fileSystem.makeDirectory(source, { recursive: true });
      yield* fileSystem.makeDirectory(parent, { recursive: true });
      yield* fileSystem.writeFileString(path.join(source, "SKILL.md"), "# Retained source\n");
      yield* fileSystem.symlink(source, target);
      const before = (yield* fileSystem.readDirectory(tempDir, { recursive: true })).sort();
      const cursor = codingAgentForId("cursor");
      const agentRepo: CodingAgentRepositoryService = {
        get: () => Effect.succeed(cursor),
        all: Effect.succeed([cursor]),
        getConfiguredAgents: () => Effect.succeed([]),
        getMaterializationAgents: () => Effect.succeed([]),
        getUnknownConfiguredAgentIds: () => Effect.succeed([]),
      };
      const layer = Layer.mergeAll(
        NativeWriteAuthorityPermissive,
        WorkspaceReadTest({ baseDir: tempDir, runtimeDir: workspaceDir }),
        Layer.succeed(CodingAgentRepository, agentRepo),
      );
      const published = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const selected = yield* fileSystem.lstat(target);
      const controlled = {
        ...fileSystem,
        rename: (from: string, to: string) =>
          fileSystem
            .rename(from, to)
            .pipe(
              Effect.andThen(
                from === target
                  ? Deferred.succeed(published, undefined).pipe(
                      Effect.andThen(Deferred.await(release)),
                    )
                  : Effect.void,
              ),
            ),
      };

      yield* Effect.gen(function* () {
        const transaction = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          targets: [parent],
          transition: reconcileAgentOutputs({
            desiredAgentIds: new Set(),
            expectedNames: expectedNames({ skill: ["review"] }),
            authority: outputAuthority({ expectedSkillSources: { review: [source] } }),
          }),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            Layer.merge(
              WorkspaceTransactionScopeTest({
                workspaceDir,
                settingsPath: path.join(tempDir, "axm.json"),
                lockPath: path.join(tempDir, "axm.lock"),
              }),
              layer,
            ),
          ),
          Effect.provideService(FileSystem.FileSystem, controlled),
          Effect.forkChild,
        );
        yield* Deferred.await(published);
        expect(yield* fileSystem.exists(target)).toBe(false);
        const interrupt = yield* Fiber.interrupt(transaction).pipe(
          Effect.forkChild({ startImmediately: true }),
        );
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(interrupt);
        const exit = yield* Fiber.await(transaction);
        expect(Exit.isFailure(exit)).toBe(true);
        if (Exit.isFailure(exit)) {
          expect(Cause.hasInterruptsOnly(exit.cause), JSON.stringify(exit.cause)).toBe(true);
        }
        expect((yield* fileSystem.readDirectory(tempDir, { recursive: true })).sort()).toEqual(
          before,
        );
        expect(yield* fileSystem.readLink(target)).toBe(source);
        expect(String(Option.getOrThrow((yield* fileSystem.lstat(target)).ino))).toBe(
          String(Option.getOrThrow(selected.ino)),
        );
        expect(yield* fileSystem.readFileString(path.join(source, "SKILL.md"))).toBe(
          "# Retained source\n",
        );
      }).pipe(Effect.ensuring(Deferred.succeed(release, undefined)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("removes only AXM-managed skill and subagent artifacts for removed agents", () =>
    Effect.gen(function* () {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-agent-cleanup-"));
      try {
        const axmDir = path.join(tempDir, ".axm");
        const canonicalSkill = path.join(
          tempDir,
          "agent_extensions",
          "registry.agentxm.ai",
          "@acme",
          "skills",
          "code-review",
          "src",
        );
        const cursorSkills = path.join(tempDir, ".cursor", "skills");
        const sharedSkills = path.join(tempDir, ".agents", "skills");
        const cursorSubagents = path.join(tempDir, ".cursor", "agents");
        fs.mkdirSync(canonicalSkill, { recursive: true });
        fs.mkdirSync(cursorSkills, { recursive: true });
        fs.mkdirSync(sharedSkills, { recursive: true });
        fs.mkdirSync(cursorSubagents, { recursive: true });

        const managedSkillLink = path.join(cursorSkills, "code-review");
        const managedSharedLink = path.join(sharedSkills, "code-review");
        const foreignChainedLink = path.join(cursorSkills, "shared-code-review");
        const unmanagedSkill = path.join(cursorSkills, "user-skill");
        fs.symlinkSync(canonicalSkill, managedSkillLink);
        fs.symlinkSync(canonicalSkill, managedSharedLink);
        fs.symlinkSync(managedSharedLink, foreignChainedLink);
        fs.mkdirSync(unmanagedSkill, { recursive: true });
        fs.writeFileSync(path.join(unmanagedSkill, "SKILL.md"), "# User skill\n");

        const managedSubagent = path.join(cursorSubagents, "reviewer.md");
        const unmanagedSubagent = path.join(cursorSubagents, "manual.md");
        fs.writeFileSync(managedSubagent, "subagent body\n");
        fs.writeFileSync(unmanagedSubagent, "# Manual subagent\n");

        const cursor = codingAgentForId("cursor");
        const agentRepo: CodingAgentRepositoryService = {
          get: () => Effect.succeed(cursor),
          all: Effect.succeed([cursor]),
          getConfiguredAgents: () => Effect.succeed([]),
          getMaterializationAgents: () => Effect.succeed([]),
          getUnknownConfiguredAgentIds: () => Effect.succeed([]),
        };
        const layer = Layer.mergeAll(
          NativeWriteAuthorityPermissive,
          NativePlatformTest,
          WorkspaceReadTest({
            baseDir: tempDir,
            runtimeDir: axmDir,
            lockfile: yield* recordedSubagents({ ".cursor/agents/reviewer.md": "subagent body\n" }),
          }),
          Layer.succeed(CodingAgentRepository, agentRepo),
        );

        const authority = outputAuthority({
          expectedSkillSources: { "code-review": [canonicalSkill] },
          expectedSubagentNames: new Set(["reviewer"]),
        });
        const result = yield* reconcileAgentOutputs({
          desiredAgentIds: new Set(),
          expectedNames: expectedNames({ skill: ["code-review"] }),
          authority,
        }).pipe(Effect.provide(layer));

        expect(result.removedPaths).toEqual(
          expect.arrayContaining([managedSkillLink, managedSubagent]),
        );
        expect(result.preservedPaths).toEqual(
          expect.arrayContaining([unmanagedSkill, unmanagedSubagent, foreignChainedLink]),
        );
        expect(fs.existsSync(managedSkillLink)).toBe(false);
        expect(fs.readlinkSync(foreignChainedLink)).toBe(managedSharedLink);
        expect(fs.existsSync(managedSharedLink)).toBe(true);
        expect(fs.existsSync(managedSubagent)).toBe(false);
        expect(fs.existsSync(unmanagedSkill)).toBe(true);
        expect(fs.existsSync(unmanagedSubagent)).toBe(true);
        expect(result.rowChanges).toEqual([
          { kind: "subagents", path: ".cursor/agents/reviewer.md", row: undefined },
        ]);
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    }),
  );
});

describe("cleanupManagedArtifactsForRemovedAgents MCP and hook artifacts", () => {
  const managedHookCommand = "agent_extensions/@acme/hooks/guard/src/guard.sh";
  const hookAuthority = {
    expectedRegions: { rule: [], knowledge: [] },
    expectedHooks: [
      {
        name: "guard",
        ref: "@acme/hooks/guard",
        scope: "project" as const,
        root: "agent_extensions/@acme/hooks/guard",
      },
    ],
    declaredMcpNames: new Set([]),
    expectedSkillSources: {},
    expectedSubagentNames: new Set<string>(),
  };

  const makeClaudeCodeLayer = (tempDir: string) => {
    const claudeCode = codingAgentForId("claude-code");
    const agentRepo: CodingAgentRepositoryService = {
      get: () => Effect.succeed(claudeCode),
      all: Effect.succeed([claudeCode]),
      getConfiguredAgents: () => Effect.succeed([]),
      getMaterializationAgents: () => Effect.succeed([]),
      getUnknownConfiguredAgentIds: () => Effect.succeed([]),
    };
    return Layer.mergeAll(
      NativeWriteAuthorityPermissive,
      NativePlatformTest,
      WorkspaceReadTest({ baseDir: tempDir, runtimeDir: path.join(tempDir, ".axm") }),
      Layer.succeed(CodingAgentRepository, agentRepo),
    );
  };

  for (const row of [
    { type: "hook", relative: ".claude/settings.json", invalid: { hooks: [] } },
    { type: "mcp-server", relative: ".mcp.json", invalid: { mcpServers: [] } },
  ] as const) {
    it.effect(`preserves unreadable ${row.type} ownership in cleanup and uninstall evidence`, () =>
      Effect.gen(function* () {
        const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-incomplete-native-cleanup-"));
        try {
          const file = path.join(tempDir, row.relative);
          const secret = "opaque-value-under-an-unfamiliar-native-env-key";
          const content = JSON.stringify({
            ...row.invalid,
            env: { UNFAMILIAR_NATIVE_SETTING: secret },
          });
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, content);
          const layer = makeClaudeCodeLayer(tempDir);
          for (const dryRun of [true, false]) {
            const result = yield* reconcileAgentOutputs({
              desiredAgentIds: new Set(["claude-code"]),
              expectedNames: expectedNames(),
              subjects: [{ type: row.type, name: "unknown-until-decoded" }],
              authority: outputAuthority({}),
              dryRun,
            }).pipe(Effect.provide(layer));
            expect(result.removedPaths).toEqual([]);
            expect(result.preservedPaths).toContain(file);
            expect(result.nativeLocations).toContainEqual(
              expect.objectContaining({
                address: expect.objectContaining({ path: file }),
                state: "unverified",
                ownership: "unverified",
              }),
            );
            expect(
              result.warnings.some(
                (warning) => warning.includes(file) && warning.includes("decode"),
              ),
            ).toBe(true);
            expect(JSON.stringify(result)).not.toContain(secret);
            expect(fs.readFileSync(file, "utf8")).toBe(content);
          }
          const artifact = yield* prepareUninstallArtifact({
            type: row.type,
            name: "unknown-until-decoded",
          }).pipe(
            Effect.provide(layer),
            Effect.provideService(WorkspaceInvariantFacts, {
              projectionFacts: Effect.succeed([]),
              projectionFactsForGraph: () => Effect.succeed([]),
            }),
          );
          expect(artifact.references).toContainEqual(
            expect.objectContaining({ path: row.relative, state: "unknown" }),
          );
          expect(JSON.stringify(artifact)).not.toContain(secret);
          expect(fs.readFileSync(file, "utf8")).toBe(content);
        } finally {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      }),
    );
  }

  it.effect("retains declared and undeclared MCP entries after agent removal", () =>
    Effect.gen(function* () {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-agent-mcp-cleanup-"));
      try {
        const mcpConfig = path.join(tempDir, ".mcp.json");
        fs.writeFileSync(
          mcpConfig,
          `${JSON.stringify(
            {
              mcpServers: {
                "acme-managed": {
                  command: "npx",
                  args: ["-y", "acme-mcp"],
                },
                "user-server": { command: "npx", args: ["-y", "user-mcp"] },
              },
            },
            null,
            2,
          )}\n`,
        );

        const result = yield* reconcileAgentOutputs({
          desiredAgentIds: new Set(),
          expectedNames: expectedNames(),
          authority: outputAuthority({
            declaredMcpNames: new Set(["acme-managed"]),
          }),
        }).pipe(Effect.provide(makeClaudeCodeLayer(tempDir)));

        const parsed: unknown = JSON.parse(fs.readFileSync(mcpConfig, "utf8"));
        expect(parsed).toEqual({
          mcpServers: {
            "acme-managed": { command: "npx", args: ["-y", "acme-mcp"] },
            "user-server": { command: "npx", args: ["-y", "user-mcp"] },
          },
        });
        expect(result.removedPaths).toEqual([]);
        expect(result.nativeLocations).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              ownership: "declared",
              state: "retained",
              reason: expect.stringContaining("does not authorize"),
            }),
          ]),
        );
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    }),
  );

  it.effect("retains all Hook groups after agent removal", () =>
    Effect.gen(function* () {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-agent-hook-cleanup-"));
      try {
        const settingsPath = path.join(tempDir, ".claude", "settings.json");
        fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
        const userGroup = {
          matcher: "Write",
          hooks: [{ type: "command", command: "./scripts/user-hook.sh" }],
        };
        const unownedCollision = {
          matcher: "Bash",
          hooks: [{ type: "command", command: managedHookCommand }],
        };
        fs.writeFileSync(
          settingsPath,
          `${JSON.stringify(
            {
              permissions: { allow: ["Bash"] },
              hooks: {
                PreToolUse: [
                  {
                    matcher: "Bash",
                    hooks: [
                      {
                        type: "command",
                        command: managedHookCommand,
                      },
                    ],
                  },
                  unownedCollision,
                  userGroup,
                ],
              },
            },
            null,
            2,
          )}\n`,
        );

        const before = fs.readFileSync(settingsPath, "utf8");
        const result = yield* reconcileAgentOutputs({
          authority: hookAuthority,
          desiredAgentIds: new Set(),
          expectedNames: expectedNames(),
        }).pipe(Effect.provide(makeClaudeCodeLayer(tempDir)));

        expect(result.removedPaths).toEqual([]);
        expect(fs.readFileSync(settingsPath, "utf8")).toBe(before);
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    }),
  );
});
