import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as ConfigProvider from "effect/ConfigProvider";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { makeWorkspaceLocation } from "../testing.js";

export const specification = defineSpecification({
  requirement: "workspace/native-locations/captures-native-inputs-at-workspace-boundary",
  title: "Selected workspaces capture native directory inputs once",
  statement:
    "AXM shall capture native directory overrides at the selected workspace boundary, share the captured values with readers and writers, and preserve configuration-source failures as typed failures before filesystem mutation.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Workspace native input capture", () => {
  it.effect("captures Skill and instruction overrides with the selected configuration root", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-native-inputs-" });
      const home = path.join(root, "home");
      const config = path.join(root, "config");
      const location = yield* makeWorkspaceLocation({
        projectRoot: decodeAbsolutePathSync(root),
        scope: "project",
        allowUninitialized: true,
      }).pipe(
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({
              env: {
                AXM_USER_HOME: home,
                AXM_CLAUDE_SKILLS_DIR: "custom/claude",
                AXM_GEMINI_CLI_SKILLS_DIR: "custom/gemini",
                XDG_CONFIG_HOME: config,
                GROK_HOME: path.join(root, "grok"),
                CODEX_HOME: path.join(root, "codex"),
                CLAUDE_CONFIG_DIR: path.join(root, "claude"),
              },
            }),
          ),
        ),
      );
      expect(location.nativeDirectoryInputs).toEqual({
        userHome: home,
        selectedFiles: {},
        skillsDirectoryOverrides: { "claude-code": "custom/claude", "gemini-cli": "custom/gemini" },
        xdgConfigRoot: config,
        userConfigRootOverrides: {
          "grok-cli": path.join(root, "grok"),
          codex: path.join(root, "codex"),
          "claude-code": path.join(root, "claude"),
        },
      });
      expect(location.userHome).toBe(home);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "keeps prior Grok CLI destinations independently by skill link and subagent projection",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-grok-placement-" });
        const home = path.join(root, "home");
        const selected = path.join(home, "other");
        const skills = path.join(home, ".grok", "skills");
        const workspace = path.join(home, ".axm", "workspace");
        const packageSource = path.join(
          workspace,
          "agent_extensions",
          "registry.agentxm.ai",
          "@agentxm",
          "skills",
          "axm",
          "src",
        );
        yield* fs.makeDirectory(skills, { recursive: true });
        yield* fs.makeDirectory(packageSource, { recursive: true });
        yield* fs.writeFileString(
          path.join(workspace, "axm.json"),
          JSON.stringify({ agents: ["grok-cli"] }),
        );
        yield* fs.makeDirectory(path.join(home, "foreign"));
        yield* fs.symlink("../../foreign", path.join(skills, "personal"));
        const capture = (scope: "project" | "user", grokHome = selected) =>
          makeWorkspaceLocation({
            projectRoot: decodeAbsolutePathSync(root),
            scope,
            allowUninitialized: true,
          }).pipe(
            Effect.provide(
              ConfigProvider.layer(
                ConfigProvider.fromEnv({
                  env: {
                    AXM_USER_HOME: home,
                    GROK_HOME: grokHome,
                  },
                }),
              ),
            ),
            Effect.map((location) => location.nativeDirectoryInputs),
          );
        expect((yield* capture("user", "")).userConfigRootOverrides).toEqual({});
        for (const relative of ["alternate", "  "]) {
          expect((yield* capture("user", relative)).userConfigRootOverrides).toEqual({
            "grok-cli": path.resolve(relative),
          });
        }
        const retained = (scope: "project" | "user") =>
          capture(scope).pipe(
            Effect.map((inputs) => inputs.retainedUserDirectories?.["grok-cli"] ?? []),
          );
        expect(yield* retained("user")).toEqual([]);
        // An existing user definition and the 0.55.0 projection for it have different meanings.
        yield* fs.makeDirectory(path.join(home, ".grok", "agents"));
        yield* fs.writeFileString(path.join(home, ".grok", "agents", "personal.md"), "Personal");
        expect(yield* retained("user")).toEqual([]);
        yield* fs.writeFileString(
          path.join(workspace, "axm.lock"),
          [
            "version = 1",
            "[projections.subagents]",
            "contract = 1",
            '[projections.subagents.units.".grok/agents/fixture-reviewer.md"]',
            'gen = "sha256:182632282a7f9a407a97c4b0ba6e474e9b364626649c37baf7cbfc2ec1796c86"',
            'output = "sha256:d9b3da0416d84f9d632b99a143cc1a0bd02cf5a030ed9b4f8bf7737ce166b9fa"',
          ].join("\n"),
        );
        expect(yield* retained("user")).toEqual(["subagent"]);
        yield* fs.symlink(path.relative(skills, packageSource), path.join(skills, "axm"));
        expect(yield* capture("user")).toMatchObject({
          userConfigRootOverrides: { "grok-cli": selected },
          retainedUserDirectories: { "grok-cli": ["subagent", "skill"] },
        });
        expect(yield* retained("project")).toEqual([]);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("preserves a directory-override provider failure", () =>
    Effect.gen(function* () {
      const failure = new ConfigProvider.SourceError({
        message: "native configuration unavailable",
      });
      const result = yield* makeWorkspaceLocation({
        projectRoot: decodeAbsolutePathSync("/project"),
        scope: "project",
        allowUninitialized: true,
      }).pipe(
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.make((key) =>
              key[0] === "AXM_CLAUDE_SKILLS_DIR" ? Effect.fail(failure) : Effect.succeed(undefined),
            ),
          ),
        ),
        Effect.flip,
      );
      expect(result._tag).toBe("ConfigError");
      if (result._tag === "ConfigError") expect(result.cause).toBe(failure);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
