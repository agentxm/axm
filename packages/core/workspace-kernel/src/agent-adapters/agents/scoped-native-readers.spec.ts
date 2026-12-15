import * as Layer from "effect/Layer";
import * as Effect from "effect/Effect";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { codingAgentForId, userScopeRefusal } from "../index.js";
import { resolveNativeReadLocation } from "../../locations/index.js";
import type { NativeConfigReadLocation } from "@agentxm/extension-model/unstable/agent-capabilities";

export const specification = defineSpecification({
  requirement: "workspace/native-locations/resolves-declared-scope-and-captured-inputs",
  title: "Native readers resolve only explicit scoped locations",
  statement:
    "AXM shall resolve native reader declarations independently of writer support, use the selected captured root for each scope, leave missing user locations unverified, and share captured directory overrides between writers and readers without asserting native runtime availability.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Scoped native locations", () => {
  it.effect(
    "resolves emerging targets in their declared filesystem scope and refuses unknown user roots",
    () =>
      Effect.gen(function* () {
        for (const [id, expected] of [
          ["fx", "/workspace/.fx/skills"],
          ["muse-code", "/workspace/.agents/skills"],
          ["mimo-code", "/workspace/.mimocode/skills"],
          ["coder-agents", "/workspace/.agents/skills"],
        ] as const) {
          expect(
            yield* codingAgentForId(id).resolveEffectiveSkillsDir({
              workspaceRoot: "/workspace",
              scope: "project",
            }),
          ).toEqual({ _tag: "supported", dir: expected });
        }
        expect(
          yield* codingAgentForId("muse-code", {
            skillsDirectoryOverrides: {},
            xdgConfigRoot: "/selected-config",
          }).resolveEffectiveSkillsDir({ workspaceRoot: "/selected-home", scope: "user" }),
        ).toEqual({ _tag: "supported", dir: "/selected-config/muse/skills" });
        expect(
          (yield* codingAgentForId("mimo-code").resolveEffectiveSkillsDir({
            workspaceRoot: "/selected-home",
            scope: "user",
          }))._tag,
        ).toBe("unverified");
        expect(
          (yield* codingAgentForId("coder-agents").resolveEffectiveSkillsDir({
            workspaceRoot: "/selected-home",
            scope: "user",
          }))._tag,
        ).toBe("unsupported");
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "resolves the two Grok Build homes without granting compatibility imports a destination",
    () =>
      Effect.gen(function* () {
        const project = { scope: "project", workspaceRoot: "/repo" } as const;
        const user = { scope: "user", workspaceRoot: "/home" } as const;
        const inputs = {
          skillsDirectoryOverrides: {},
          userConfigRootOverrides: { "grok-cli": "/custom" },
        };
        const desktop = codingAgentForId("cursor", inputs);
        const cli = codingAgentForId("grok-cli", inputs);
        expect(yield* desktop.resolveEffectiveSkillsDir(project)).toMatchObject({
          dir: "/repo/.cursor/skills",
        });
        expect(yield* desktop.resolveEffectiveSkillsDir(user)).toMatchObject({
          dir: "/home/.agents/skills",
        });
        expect(yield* cli.resolveEffectiveSkillsDir(project)).toMatchObject({
          dir: "/repo/.grok/skills",
        });
        expect(yield* cli.resolveEffectiveSkillsDir(user)).toMatchObject({ dir: "/custom/skills" });
        expect(
          (yield* cli.resolveNativeReadLocations({ ...user, kind: "skill" })).map(
            (loc) => loc.path,
          ),
        ).toEqual(["/custom/skills", "/home/.agents/skills"]);
        expect(
          (yield* desktop.resolveNativeReadLocations({ ...user, kind: "skill" })).map(
            (loc) => loc.path,
          ),
        ).toEqual([
          "/home/.agents/skills",
          "/home/.cursor/skills",
          "/home/.claude/skills",
          "/home/.codex/skills",
        ]);
        expect(yield* cli.resolveEffectiveSubagentsDir(user)).toMatchObject({
          dir: "/custom/agents",
        });
        const existing = codingAgentForId("grok-cli", {
          ...inputs,
          retainedUserDirectories: { "grok-cli": ["skill", "subagent"] },
        });
        expect(yield* existing.resolveEffectiveSubagentsDir(user)).toMatchObject({
          dir: "/home/.grok/agents",
        });
        expect(yield* existing.resolveEffectiveSubagentsDir(project)).toMatchObject({
          dir: "/repo/.grok/agents",
        });
        expect(
          (yield* existing.resolveNativeReadLocations({ ...user, kind: "subagent" })).map((loc) => [
            loc.path,
            loc.declaration.role,
          ]),
        ).toEqual([
          ["/home/.grok/agents", "primary"],
          ["/custom/agents", "additional"],
        ]);
        expect(yield* existing.resolveEffectiveSkillsDir(user)).toMatchObject({
          dir: "/home/.grok/skills",
        });
        expect(yield* existing.resolveEffectiveSkillsDir(project)).toMatchObject({
          dir: "/repo/.grok/skills",
        });
        expect(
          (yield* existing.resolveNativeReadLocations({ ...user, kind: "skill" })).map(
            (loc) => loc.path,
          ),
        ).toContain("/custom/skills");
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "applies captured config roots only to declarations with explicit override semantics",
    () =>
      Effect.gen(function* () {
        const path = yield* Path.Path;
        const location: NativeConfigReadLocation = {
          id: "user",
          scope: "user",
          root: "home",
          path: ".codex/config.toml",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: { kind: "always" },
          provenance: { kind: "capability-sources" },
          format: "toml",
          keyPath: ["mcp_servers"],
          configRootRelativePath: "config.toml",
        };
        const args = { workspaceRoot: "/selected-home", scope: "user" as const };
        const inputs = {
          skillsDirectoryOverrides: {},
          userConfigRootOverrides: { codex: "/selected-config" },
        };
        expect(resolveNativeReadLocation(path, "codex", location, args, inputs)).toMatchObject({
          path: "/selected-config/config.toml",
          nativeRoot: "/selected-config",
        });
        const { configRootRelativePath: _override, ...compatibility } = location;
        expect(resolveNativeReadLocation(path, "codex", compatibility, args, inputs)?.path).toBe(
          "/selected-home/.codex/config.toml",
        );
        expect(
          resolveNativeReadLocation(
            path,
            "codex",
            { ...location, applicability: { kind: "conditional", condition: "profile selected" } },
            args,
            inputs,
          ),
        ).toBeUndefined();
        expect(
          resolveNativeReadLocation(
            path,
            "codex",
            { ...location, applicability: { kind: "conditional", condition: "profile selected" } },
            args,
            inputs,
            { includeConditional: true },
          ),
        ).toMatchObject({
          path: "/selected-config/config.toml",
          availability: "unverified-condition",
        });
        expect(
          resolveNativeReadLocation(path, "codex", location, { ...args, scope: "project" }, inputs),
        ).toBeUndefined();
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("retains an explicitly selected XDG authority outside the selected home", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const location: NativeConfigReadLocation = {
        id: "user",
        scope: "user",
        root: "xdg-config",
        path: "agent/config.json",
        shape: "file",
        role: "primary",
        status: "canonical",
        applicability: { kind: "always" },
        provenance: { kind: "capability-sources" },
        format: "json",
      };
      const args = { workspaceRoot: "/selected-home", scope: "user" as const };
      expect(
        resolveNativeReadLocation(path, "agent", location, args, {
          skillsDirectoryOverrides: {},
          xdgConfigRoot: "/selected-xdg",
        }),
      ).toMatchObject({ nativeRoot: "/selected-xdg", path: "/selected-xdg/agent/config.json" });
      expect(
        resolveNativeReadLocation(path, "agent", location, args, { skillsDirectoryOverrides: {} }),
      ).toBeUndefined();
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("uses the selected home for native Subagents without consulting ambient HOME", () =>
    Effect.gen(function* () {
      const agent = codingAgentForId("claude-code");
      const outcome = yield* agent.resolveEffectiveSubagentsDir({
        workspaceRoot: "/selected/home",
        scope: "user",
      });
      expect(outcome).toEqual({
        _tag: "supported",
        dir: "/selected/home/.claude/agents",
        warnings: [],
      });
    }).pipe(
      Effect.provide(
        Layer.merge(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { HOME: "/foreign" } })),
          NodeServices.layer,
        ),
      ),
    ),
  );

  for (const id of ["antigravity", "antigravity-cli"] as const) {
    it.effect(
      `selects the shared Skill targets and preserves additional reader roots for ${id}`,
      () =>
        Effect.gen(function* () {
          const agent = codingAgentForId(id);
          for (const [scope, workspaceRoot, target] of [
            ["project", "/work", "/work/.agents/skills"],
            ["user", "/home/selected", "/home/selected/.gemini/config/skills"],
          ] as const) {
            expect(yield* agent.resolveEffectiveSkillsDir({ workspaceRoot, scope })).toEqual({
              _tag: "supported",
              dir: target,
            });
            const resolved = yield* agent.resolveNativeReadLocations({
              workspaceRoot,
              scope,
              kind: "skill",
            });
            const paths = resolved.map((reader) => reader.path);
            expect(paths.filter((path) => path === target)).toHaveLength(1);
            if (scope === "user") {
              expect(paths).toContain("/home/selected/.agents/skills");
              for (const extra of [".gemini/antigravity-cli/skills", ".gemini/skills"])
                expect(paths.includes(`/home/selected/${extra}`)).toBe(id === "antigravity-cli");
            }
          }
        }).pipe(Effect.provide(NodeServices.layer)),
    );
  }

  it.effect("keeps a modeled native user reader distinct from workspace setup refusal", () =>
    Effect.gen(function* () {
      const agent = codingAgentForId("antigravity");
      const readers = yield* agent.resolveNativeReadLocations({
        workspaceRoot: "/selected/home",
        scope: "user",
        kind: "subagent",
      });
      expect(readers).toEqual([
        expect.objectContaining({ path: "/selected/home/.gemini/config/agents" }),
      ]);
      expect(
        userScopeRefusal({ agentId: agent.id, agentName: "Antigravity", type: "subagents" }),
      ).toBe(
        "AXM workspace setup manages only project-scope subagents for Antigravity; Antigravity supports user-scope subagents natively",
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("does not invent a user path from a project path", () =>
    Effect.gen(function* () {
      const agent = codingAgentForId("qoder");
      const outcome = yield* agent.resolveEffectiveSkillsDir({
        workspaceRoot: "/selected/home",
        scope: "user",
      });
      expect(outcome._tag).toBe("unverified");
      expect(
        yield* agent.resolveNativeReadLocations({
          workspaceRoot: "/selected/home",
          scope: "user",
          kind: "skill",
        }),
      ).toEqual([]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("retains a file reader whose native ownership writer is unsupported", () =>
    Effect.gen(function* () {
      const agent = codingAgentForId("ibm-bob");
      expect(
        (yield* agent.resolveEffectiveSubagentsDir({
          workspaceRoot: "/selected/home",
          scope: "user",
        }))._tag,
      ).toBe("unsupported");
      const readers = yield* agent.resolveNativeReadLocations({
        workspaceRoot: "/selected/home",
        scope: "user",
        kind: "subagent",
      });
      expect(readers).toHaveLength(1);
      expect(readers[0]).toMatchObject({
        path: "/selected/home/.bob/settings/custom_modes.yaml",
        declaration: { shape: "file" },
      });
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "resolves captured overrides identically for writers and observers with unverified native availability",
    () =>
      Effect.gen(function* () {
        const agent = codingAgentForId("claude-code", {
          skillsDirectoryOverrides: { "claude-code": "native/custom" },
        });
        const writer = yield* agent.resolveEffectiveSkillsDir({
          workspaceRoot: "/project",
          scope: "project",
        });
        const readers = yield* agent.resolveNativeReadLocations({
          workspaceRoot: "/project",
          scope: "project",
          kind: "skill",
        });
        expect(writer).toEqual({ _tag: "supported", dir: "/project/native/custom" });
        expect(readers[0]).toMatchObject({
          path: "/project/native/custom",
          availability: "unverified-override",
        });
      }).pipe(Effect.provide(NodeServices.layer)),
  );
});
