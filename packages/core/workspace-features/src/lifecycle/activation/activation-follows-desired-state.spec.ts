import { extensionTypeToPlural } from "@agentxm/extension-model/unstable/extensions";
import { fileRegistryPackagePath } from "../../testing/install-world.js";
import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Result from "effect/Result";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { contentUnder, localLifecycleRows } from "../install/test-helpers.js";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import {
  DesiredStateReader,
  parseLockfileToml,
  WorkspaceRecords,
} from "@agentxm/workspace-kernel/workspace-state";
import { SourceHostProviders } from "@agentxm/workspace-kernel/sources";
import { PlanSources } from "@agentxm/workspace-kernel/planning";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { makeLifecycleFixture, type LifecycleFixture } from "../testing.js";
import { writeAgentSkillDirectory } from "../../testing/local-packages.js";
import {
  applyActivation,
  applyActivationAcceptingExecutionChanges,
  previewActivation,
  workspaceWithAuthoredExtension,
} from "./test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/activation-follows-desired-state",
  title: "Activation preserves leaf content and realizes Pack dependency routes",
  statement:
    "When a desired leaf extension is disabled or enabled, including one reached only through a Pack, AXM shall record an activation preference that takes precedence over inherited activation, realize its resulting agent surfaces, and preserve its canonical content and accepted resolution; Pack activation shall preserve the Pack itself while realizing or withdrawing its dependency route, retiring exclusively unreachable acquired members when no retained native registrations reference their code, and retaining members reached elsewhere or needed by native references, and enabling a Pack whose member would have an effective constraint no version satisfies shall change nothing and report that conflict; enabling a Subagent with configured targets shall require at least one compatible native implementation, report unsupported targets without a role-Skill fallback, and preserve separately authored Skills; re-enabling a Skill shall restore its entry document byte for byte for every agent surface, whichever entry-document format the Skill was authored in. Activation shall preserve present acquired drift, refuse to enable it, and direct restoration through explicit install; a missing acquired Pack manifest shall not prevent unrelated activation when accepted dependencies establish its graph.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "agent-interoperability"],
  boundaryRationale:
    "Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const decodeLockfileDocument = Schema.decodeUnknownSync(
  Schema.Record(Schema.String, Schema.Unknown),
);

/** The lockfile's accepted resolutions: everything but its projection generation records. */
const acceptedResolutions = (lockfile: string): string =>
  JSON.stringify(
    Object.entries(decodeLockfileDocument(parseLockfileToml(lockfile).document)).filter(
      ([key]) => key !== "projections",
    ),
  );

describe("Activation follows desired state", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const track = (fixture: LifecycleFixture): LifecycleFixture => {
    cleanups.push(fixture.cleanup);
    return fixture;
  };

  it.effect("refuses to enable drifted acquired content without replacing it", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    world.registry.writeSkill("review", [{ version: "1.0.0", body: "Accepted guidance." }]);
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: "@acme/skills/review@^1.0.0" },
            }),
          );
          yield* applyActivation({ type: "skill", name: "review", enabled: false });
          world.workspace.writeFile(
            `${fileRegistryPackagePath(world.registry, "skills", "review")}/src/SKILL.md`,
            "Locally edited acquired content.\n",
          );
          const before = world.workspace.snapshot();
          const result = yield* applyActivation({ type: "skill", name: "review", enabled: true });
          expect(
            result._tag === "Resolved" ? result.outcome : result._tag,
            JSON.stringify(result),
          ).toBe("failed");
          if (result._tag === "Resolved") {
            expect(result.operationResult.failure).toMatchObject({
              category: "conflict",
              detail: expect.stringContaining("move it aside before running axm sync"),
            });
          }
          expect(world.workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("enables an unrelated Skill beside a missing acquired Pack without source work", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    for (const name of ["member", "review"])
      world.registry.writeSkill(name, [{ version: "1.0.0", body: `${name} guidance.` }]);
    world.registry.writePack("toolkit", [
      {
        version: "1.0.0",
        dependencies: { "@acme/skills/member": "^1.0.0" },
      },
    ]);
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: "@acme/packs/toolkit@^1.0.0" },
            }),
          );
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: "@acme/skills/review@^1.0.0" },
            }),
          );
          yield* applyActivation({ type: "skill", name: "review", enabled: false });
          const pack = fileRegistryPackagePath(world.registry, "packs", "toolkit");
          fs.rmSync(nodePath.join(world.workspace.root, pack), { recursive: true });
          const before = world.workspace.snapshot();
          const accepted = world.workspace.readFile("axm.lock");
          const sources = yield* SourceHostProviders;
          const planSources = yield* PlanSources;
          const unexpected = () =>
            Effect.die("Unrelated activation must not fetch an acquired Pack graph");
          yield* Effect.gen(function* () {
            const request = { type: "skill", name: "review", enabled: true } as const;
            const preview = yield* previewActivation(request);
            expect(preview._tag === "Resolved" ? preview.outcome : preview._tag).toBe("previewed");
            expect(world.workspace.snapshot()).toEqual(before);
            const result = yield* applyActivation(request);
            expect(result._tag === "Resolved" ? result.outcome : result._tag).toBe("applied");
          }).pipe(
            Effect.provideService(SourceHostProviders, {
              ...sources,
              find: unexpected,
              resolveNamedRegistry: unexpected,
              fetch: unexpected,
            }),
            Effect.provideService(PlanSources, { ...planSources, acquire: unexpected }),
          );
          expect(acceptedResolutions(world.workspace.readFile("axm.lock"))).toBe(
            acceptedResolutions(accepted),
          );
          expect(world.workspace.exists(pack)).toBe(false);
          expect(world.workspace.readFile(".claude/skills/review/SKILL.md")).toContain(
            "review guidance.",
          );
          expect(world.workspace.readFile(".claude/skills/member/SKILL.md")).toContain(
            "member guidance.",
          );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  // A Skill copies canonical bytes into agent surfaces; a Hook registers
  // canonical code for execution; a Rule passes the instruction gate and is
  // re-judged into the shared instruction render. Subagents and Knowledge
  // take the Skill and Rule paths.
  const reEnableRows = localLifecycleRows.filter(
    (row) => row.type === "skill" || row.type === "rule" || row.type === "hook",
  );
  it.effect.each(reEnableRows)(
    "re-enables local $type from accepted content after upstream changes",
    (row) => {
      const world = makeInstallWorld();
      cleanups.push(world.cleanup);
      const { workspace } = world;
      const name = "review";
      const source = row.writePackage(workspace.root, { name });
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({ type: row.type, subject: { kind: "source", source } }),
            );
            yield* applyActivation({ type: row.type, name, enabled: false });
            const accepted = workspace.readFile("axm.lock");
            const canonical = `agent_extensions/_local/project/vendor/${name}/${row.canonicalFile(name)}`;
            const content = workspace.readFile(canonical);
            workspace.writeFile(
              `vendor/${name}/${row.canonicalFile(name)}`,
              `${content}\nUpstream changed.\n`,
            );
            const enabled = yield* applyActivationAcceptingExecutionChanges({
              type: row.type,
              name,
              enabled: true,
            });
            expect(enabled._tag === "Resolved" ? enabled.outcome : enabled._tag).toBe("applied");
            expect(acceptedResolutions(workspace.readFile("axm.lock"))).toBe(
              acceptedResolutions(accepted),
            );
            expect(workspace.readFile(canonical)).toBe(content);
            row.expectRealized(workspace, name);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  /** Publish `review` of `type` and a `reviews` Pack whose only member it is. */
  const publishPackMember = (
    registry: ReturnType<typeof makeInstallWorld>["registry"],
    type: "skill" | "mcp-server" | "rule" | "hook",
    name: string,
  ): void => {
    switch (type) {
      case "skill":
        registry.writeSkill(name, [{ version: "1.0.0", body: "Review." }]);
        break;
      case "rule":
        registry.writeRule(name, [{ version: "1.0.0", body: "Review." }]);
        break;
      case "hook":
        registry.writeHook(name, [{ version: "1.0.0" }]);
        break;
      case "mcp-server":
        registry.writeMcp(name, [{ version: "1.0.0" }]);
        break;
    }
    registry.writePack("reviews", [
      {
        version: "1.0.0",
        dependencies: { [`@acme/${extensionTypeToPlural[type]}/${name}`]: "^1.0.0" },
      },
    ]);
  };

  // Pack-only Skills and Subagents are disabled by the re-enable examples
  // below; these rows cover the withdrawal kinds those do not: an MCP
  // connection's native entry and a Hook's native registration.
  for (const type of ["mcp-server", "hook"] as const) {
    it.effect(`disables a Pack-only ${type} through explicit intent`, () => {
      const world = makeInstallWorld();
      cleanups.push(world.cleanup);
      const { workspace, registry } = world;
      const name = "review";
      publishPackMember(registry, type, name);
      return workspace
        .provide(
          Effect.gen(function* () {
            const installed = yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "pack",
                subject: { kind: "source", source: "@acme/packs/reviews" },
              }),
            );
            expect(deriveOperationOutcome(installed), JSON.stringify(installed)).toBe("applied");
            const accepted = workspace.readFile("axm.lock");
            yield* applyActivation({ type, name, enabled: false });
            const graph = yield* DesiredStateReader.graph;
            expect(
              graph.nodes.find((node) => node.type === type && node.name === name)?.enabled,
            ).toBe(false);
            expect(acceptedResolutions(workspace.readFile("axm.lock"))).toBe(
              acceptedResolutions(accepted),
            );
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
  }

  // One row per retirement and withdrawal route: a per-agent Skill surface,
  // the shared instruction render, a Hook whose package the disable keeps,
  // and an MCP connection's native entry.
  for (const type of ["skill", "rule", "hook", "mcp-server"] as const) {
    it.effect(
      `disabling a Pack retires its exclusive ${type} and enabling realizes it again`,
      () => {
        const world = makeInstallWorld();
        cleanups.push(world.cleanup);
        const { workspace, registry } = world;
        const name = "review";
        publishPackMember(registry, type, name);
        return workspace
          .provide(
            Effect.gen(function* () {
              yield* applyInstallAcceptingExecutionChanges(
                installRequest({
                  type: "pack",
                  subject: { kind: "source", source: "@acme/packs/reviews" },
                }),
              );
              const packContent = workspace.readFile(
                `${fileRegistryPackagePath(registry, "packs", "reviews")}/pack.json`,
              );
              const disabled = yield* applyActivation({
                type: "pack",
                name: "reviews",
                enabled: false,
              });
              expect(disabled._tag === "Resolved" ? disabled.outcome : disabled._tag).toBe(
                "applied",
              );
              const graph = yield* DesiredStateReader.graph;
              expect(
                graph.nodes.find((node) => node.type === type && node.name === name),
              ).toBeUndefined();
              expect(
                workspace.exists(
                  fileRegistryPackagePath(registry, extensionTypeToPlural[type], name),
                ),
              ).toBe(type === "hook");
              if (type === "hook")
                expect(workspace.readFile(".claude/settings.json")).not.toContain(`/${name}/src/`);
              expect(
                workspace.readFile(
                  `${fileRegistryPackagePath(registry, "packs", "reviews")}/pack.json`,
                ),
              ).toBe(packContent);
              const enabled = yield* applyActivationAcceptingExecutionChanges({
                type: "pack",
                name: "reviews",
                enabled: true,
              });
              expect(enabled._tag === "Resolved" ? enabled.outcome : enabled._tag).toBe("applied");
              expect(
                workspace.exists(
                  fileRegistryPackagePath(registry, extensionTypeToPlural[type], name),
                ),
              ).toBe(true);
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      },
    );
  }

  it.effect("disables a Pack's MCP through the host enable flag with a pure exact preview", () => {
    const world = makeInstallWorld({ settings: { agents: ["codex"] } });
    cleanups.push(world.cleanup);
    const { workspace, registry } = world;
    registry.writeMcp("review", [{ version: "1.0.0" }]);
    registry.writePack("reviews", [
      { version: "1.0.0", dependencies: { "@acme/mcps/review": "^1.0.0" } },
    ]);
    const foreign = '[mcp_servers.foreign]\ncommand = "keep"\n';
    workspace.writeFile(".codex/config.toml", foreign);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: "@acme/packs/reviews" },
            }),
          );
          expect(workspace.readFile(".codex/config.toml")).toContain("enabled = true");
          const before = workspace.snapshot();
          const request = { type: "pack", name: "reviews", enabled: false } as const;
          const preview = yield* previewActivation(request);
          expect(preview._tag === "Resolved" ? preview.outcome : preview._tag).toBe("previewed");
          expect(workspace.snapshot()).toEqual(before);
          if (preview._tag === "Resolved" && preview.candidate._tag === "SetActivation")
            expect(preview.candidate.artifact.nativeLocations).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  scope: "project",
                  configuredConsumers: ["codex"],
                  state: "updated",
                  ownership: "declared",
                  address: expect.objectContaining({
                    kind: "key-path",
                    keys: ["mcp_servers", "review"],
                  }),
                }),
              ]),
            );
          const disabled = yield* applyActivation(request);
          expect(
            disabled._tag === "Resolved" ? disabled.outcome : disabled._tag,
            JSON.stringify(disabled),
          ).toBe("applied");
          expect(workspace.readFile(".codex/config.toml")).toContain("enabled = false");
          expect(workspace.readFile(".codex/config.toml")).toContain(foreign);
          const enabled = yield* applyActivationAcceptingExecutionChanges({
            ...request,
            enabled: true,
          });
          expect(enabled._tag === "Resolved" ? enabled.outcome : enabled._tag).toBe("applied");
          expect(workspace.readFile(".codex/config.toml")).toContain("enabled = true");
          expect(workspace.readFile(".codex/config.toml")).toContain(foreign);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "rejects a newly enabled Pack constraint that conflicts with retained accepted content",
    () => {
      const world = makeInstallWorld({
        settings: { packs: { reviews: { source: "workspace", enabled: false } } },
      });
      cleanups.push(world.cleanup);
      const { workspace, registry } = world;
      registry.writeSkill("review", [{ version: "1.0.0", body: "Accepted review." }]);
      workspace.writeFile(
        "packs/reviews/pack.json",
        JSON.stringify({
          owner: "@acme",
          type: "pack",
          name: "reviews",
          version: "1.0.0",
          description: "Review tools",
          dependencies: { "@acme/skills/review": "^2.0.0" },
        }),
      );
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "skill",
                subject: { kind: "source", source: "@acme/skills/review" },
              }),
            );
            const settings = workspace.readFile("axm.json");
            const accepted = workspace.readFile("axm.lock");
            const content = contentUnder(workspace, "agent_extensions");
            const result = yield* applyActivation({
              type: "pack",
              name: "reviews",
              enabled: true,
            }).pipe(Effect.result);
            expect(Result.isFailure(result)).toBe(true);
            if (Result.isFailure(result))
              expect(JSON.stringify(result.failure)).toContain("accepted-resolution-incompatible");
            expect(workspace.readFile("axm.json")).toBe(settings);
            expect(acceptedResolutions(workspace.readFile("axm.lock"))).toBe(
              acceptedResolutions(accepted),
            );
            expect(contentUnder(workspace, "agent_extensions")).toEqual(content);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("refuses to enable a Pack whose member range excludes a direct pin", () => {
    const world = makeInstallWorld({
      settings: { packs: { reviews: { source: "workspace", enabled: false } } },
    });
    cleanups.push(world.cleanup);
    const { workspace, registry } = world;
    registry.writeSkill("review", [
      { version: "1.0.0", body: "First review." },
      { version: "2.0.0", body: "Pinned review." },
    ]);
    workspace.writeFile(
      "packs/reviews/pack.json",
      JSON.stringify({
        owner: "@acme",
        type: "pack",
        name: "reviews",
        version: "1.0.0",
        description: "Review tools",
        dependencies: { "@acme/skills/review": "^1.0.0" },
      }),
    );
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: "@acme/skills/review@2.0.0" },
            }),
          );
          const settings = workspace.readFile("axm.json");
          const accepted = workspace.readFile("axm.lock");
          const content = contentUnder(workspace, "agent_extensions");

          const result = yield* applyActivation({
            type: "pack",
            name: "reviews",
            enabled: true,
          }).pipe(Effect.result);

          // The pin and the Pack range admit no common version: the enable is
          // refused on that conflict, naming both contributors, before a write.
          expect(Result.isFailure(result)).toBe(true);
          if (Result.isFailure(result)) {
            expect(result.failure).toMatchObject({ category: "conflict" });
            expect(JSON.stringify(result.failure)).toContain("unsatisfiable");
            expect(JSON.stringify(result.failure)).toContain("^1.0.0");
            expect(JSON.stringify(result.failure)).toContain("2.0.0");
          }
          expect(workspace.readFile("axm.json")).toBe(settings);
          expect(acceptedResolutions(workspace.readFile("axm.lock"))).toBe(
            acceptedResolutions(accepted),
          );
          expect(contentUnder(workspace, "agent_extensions")).toEqual(content);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  /** Every authored file the workspace holds for the extension, as bytes. */
  const authoredContent = (fixture: LifecycleFixture, relative: string) =>
    fixture.readFile(nodePath.join(relative, "src", "SKILL.md"));

  it.effect(
    "disabling a skill suspends its agent surfaces and preserves canonical content and the lockfile",
    () => {
      // Seeded disabled, then enabled, so the projection under test exists
      // because activation created it rather than because a fixture wrote it.
      const fixture = track(
        workspaceWithAuthoredExtension({ type: "skill", name: "code-review", enabled: false }),
      );
      return fixture
        .provide(
          Effect.gen(function* () {
            yield* applyActivation({ type: "skill", name: "code-review", enabled: true });
            expect(fixture.exists(".claude/skills/code-review")).toBe(true);
            const contentBefore = authoredContent(fixture, "skills/code-review");
            const lockBefore = fixture.readFile("axm.lock");

            const settled = yield* applyActivation({
              type: "skill",
              name: "code-review",
              enabled: false,
            });

            expect(settled._tag).toBe("Resolved");
            expect(fixture.exists(".claude/skills/code-review")).toBe(false);
            // Content and the accepted resolution are untouched: disabling
            // suspends a projection, it does not give back what was acquired.
            expect(authoredContent(fixture, "skills/code-review")).toBe(contentBefore);
            expect(fixture.readFile("axm.lock")).toBe(lockBefore);
            expect(JSON.parse(fixture.readFile("axm.json"))).toMatchObject({
              skills: { "code-review": { enabled: false } },
            });
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("enabling the skill restores its agent surfaces exactly", () => {
    const fixture = track(
      workspaceWithAuthoredExtension({ type: "skill", name: "code-review", enabled: false }),
    );
    return fixture
      .provide(
        Effect.gen(function* () {
          yield* applyActivation({ type: "skill", name: "code-review", enabled: true });
          const projectedBefore = fixture.readFile(".claude/skills/code-review/SKILL.md");
          const contentBefore = authoredContent(fixture, "skills/code-review");
          const lockBefore = fixture.readFile("axm.lock");

          yield* applyActivation({ type: "skill", name: "code-review", enabled: false });
          yield* applyActivation({ type: "skill", name: "code-review", enabled: true });

          expect(fixture.readFile(".claude/skills/code-review/SKILL.md")).toBe(projectedBefore);
          expect(authoredContent(fixture, "skills/code-review")).toBe(contentBefore);
          expect(fixture.readFile("axm.lock")).toBe(lockBefore);
          expect(JSON.parse(fixture.readFile("axm.json"))).not.toMatchObject({
            skills: { "code-review": { enabled: false } },
          });
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect.each([
    { urls: [], expected: "server.remotes" },
    { urls: ["https://service.test/secret-path?key=sentinel"], expected: "server.remotes[0].url" },
    {
      urls: ["https://first.test/mcp", "https://second.test/mcp"],
      expected: "server.remotes[1].url",
    },
    {
      urls: ["https://new.test/mcp"],
      selected: "https://old.test/mcp",
      expected: "no longer matches",
    },
  ])(
    "leaves an unselected or changed MCP distribution inactive and identifies $expected",
    ({ urls, selected, expected }) => {
      const fixture = track(
        makeLifecycleFixture({
          settings: {
            owner: "@acme",
            agents: ["claude-code"],
            mcpServers: {
              context: {
                source: "workspace",
                enabled: false,
                ...(selected === undefined
                  ? {}
                  : {
                      distribution: { kind: "remote", transport: "streamable-http", url: selected },
                    }),
              },
            },
          },
        }),
      );
      const directory = nodePath.join(fixture.root, "mcps", "context");
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(
        nodePath.join(directory, "mcp.json"),
        JSON.stringify({
          owner: "@acme",
          type: "mcp-server",
          name: "context",
          version: "0.1.0",
          description: "Test server",
          server: {
            name: "com.example/context",
            description: "Test server",
            version: "0.1.0",
            remotes: urls.map((url) => ({ type: "streamable-http", url })),
          },
        }),
      );
      const before = fixture.snapshot();
      return fixture
        .provide(
          Effect.gen(function* () {
            const failure = yield* applyActivation({
              type: "mcp-server",
              name: "context",
              enabled: true,
            }).pipe(Effect.flip);
            expect(failure).toMatchObject({
              detail: expect.stringContaining("mcpServers.context.distribution"),
            });
            expect(failure).toMatchObject({ detail: expect.stringContaining(expected) });
            expect(failure).not.toMatchObject({ detail: expect.stringContaining("secret-path") });
            expect(fixture.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect(
    "previews the selected remote, authentication and every reader of a shared file",
    () => {
      const url = "https://service.test/mcp?tenant=hidden";
      const readers = ["claude-code", "github-copilot-cli"];
      const fixture = track(
        makeLifecycleFixture({
          settings: {
            owner: "@acme",
            agents: readers,
            mcpServers: {
              design: {
                source: "workspace",
                enabled: false,
                auth: { type: "native-oauth" },
                distribution: { kind: "remote", transport: "streamable-http", url },
              },
            },
          },
        }),
      );
      const directory = nodePath.join(fixture.root, "mcps", "design");
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(
        nodePath.join(directory, "mcp.json"),
        JSON.stringify({
          owner: "@acme",
          type: "mcp-server",
          name: "design",
          version: "0.1.0",
          description: "Test server",
          server: {
            name: "ai.acme/design",
            description: "Test server",
            version: "0.1.0",
            remotes: [{ type: "streamable-http", url }],
          },
        }),
      );
      const before = fixture.snapshot();
      return fixture
        .provide(
          Effect.gen(function* () {
            const preview = yield* previewActivation({
              type: "mcp-server",
              name: "design",
              enabled: true,
            });
            if (preview._tag !== "Resolved") return yield* Effect.die("Missing activation preview");
            const summary = preview.operationResult.description;
            expect(summary).toMatchObject({
              value: expect.stringContaining("https://service.test/mcp"),
            });
            expect(summary).toMatchObject({ value: expect.stringContaining("Host-managed OAuth") });
            expect(JSON.stringify(summary)).not.toContain("tenant=hidden");
            expect(preview.operationResult.units[0]?.artifact?.targets).toContainEqual(
              expect.objectContaining({
                path: expect.stringMatching(/\.mcp\.json$/u),
                agentIds: readers,
              }),
            );
            expect(fixture.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("previously stored host headers allow disable without losing other settings", () => {
    const fixture = track(
      makeLifecycleFixture({
        settings: {
          agents: ["claude-code"],
          mcpServers: {
            context: {
              connection: {
                transport: "streamable-http",
                url: "https://example.test/mcp",
                headers: { "Mcp-Param-Name": "private" },
              },
            },
            other: { connection: { transport: "stdio", command: "keep" } },
          },
        },
      }),
    );
    fs.writeFileSync(
      nodePath.join(fixture.root, ".mcp.json"),
      JSON.stringify({
        mcpServers: {
          context: {
            type: "http",
            url: "https://example.test/mcp",
            headers: { "Mcp-Param-Name": "private" },
          },
          other: { command: "keep" },
        },
      }),
    );
    return fixture
      .provide(
        Effect.gen(function* () {
          yield* applyActivation({ type: "mcp-server", name: "context", enabled: false });
          expect(JSON.parse(fixture.readFile("axm.json"))).toMatchObject({
            mcpServers: { context: { enabled: false }, other: { connection: { command: "keep" } } },
          });
          expect(JSON.parse(fixture.readFile(".mcp.json"))).toEqual({
            mcpServers: { other: { command: "keep" } },
          });
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "disabling and enabling an inline MCP connection changes only its agent projection",
    () => {
      // An inline server is declared in settings and has no acquired package, so
      // it is seeded as the settings entry the workspace records, not installed.
      const fixture = track(
        makeLifecycleFixture({
          settings: {
            agents: ["claude-code"],
            mcpServers: {
              context: {
                connection: { transport: "stdio", command: "npx", args: ["context-server"] },
                enabled: false,
              },
            },
          },
        }),
      );
      return fixture
        .provide(
          Effect.gen(function* () {
            const lockBefore = fixture.readFile("axm.lock");

            yield* applyActivation({ type: "mcp-server", name: "context", enabled: true });
            expect(fixture.readFile(".mcp.json")).toContain('"context"');
            expect(fixture.readFile("axm.lock")).toBe(lockBefore);

            yield* applyActivation({ type: "mcp-server", name: "context", enabled: false });
            expect(fixture.readFile(".mcp.json")).not.toContain('"context"');
            expect(JSON.parse(fixture.readFile("axm.json"))).toMatchObject({
              mcpServers: { context: { connection: { command: "npx" }, enabled: false } },
            });
            // The lockfile never moved: an inline server has no acquired package
            // and therefore no accepted resolution to change.
            expect(fixture.readFile("axm.lock")).toBe(lockBefore);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  /**
   * The two entry-document layouts a Skill can be authored in. Re-enabling
   * has to restore the same bytes from either one, so the rule is exercised
   * across both rather than only the layout the workspace writes itself.
   */
  const FORMAT_NAME = "format-review";

  interface SkillFormatRow {
    readonly format: "agent-skill" | "workspace";
    /** Where the workspace keeps this format's authored Skill content. */
    readonly contentRoot: string;
    readonly seed: () => {
      readonly fixture: LifecycleFixture;
      /** The entry document's bytes, as authored. */
      readonly instructions: string;
      /** A directory the workspace must acquire the Skill from first. */
      readonly installFrom?: string;
    };
  }

  const skillFormats: ReadonlyArray<SkillFormatRow> = [
    {
      format: "agent-skill",
      contentRoot: "agent_extensions",
      seed: () => {
        // A bare `SKILL.md` with no `skill.json` and no `src/`: the layout a
        // Skill arrives in when it was authored for an agent, not for AXM.
        const fixture = makeLifecycleFixture({
          sources: "live",
          settings: { owner: "@acme", agents: ["claude-code"] },
        });
        const source = writeAgentSkillDirectory(fixture.root, { name: FORMAT_NAME });
        return {
          fixture,
          instructions: fs.readFileSync(nodePath.join(source, "SKILL.md"), "utf8"),
          installFrom: source,
        };
      },
    },
    {
      format: "workspace",
      contentRoot: "skills",
      seed: () => {
        const fixture = workspaceWithAuthoredExtension({
          type: "skill",
          name: FORMAT_NAME,
          enabled: false,
        });
        return {
          fixture,
          instructions: fixture.readFile(nodePath.join("skills", FORMAT_NAME, "src", "SKILL.md")),
        };
      },
    },
  ];

  it.effect.each(skillFormats)(
    "restores the $format Skill entry document without changing its content",
    ({ contentRoot, seed }) => {
      const { fixture, instructions, installFrom } = seed();
      track(fixture);
      return fixture
        .provide(
          Effect.gen(function* () {
            if (installFrom !== undefined) {
              yield* applyInstallAcceptingExecutionChanges(
                installRequest({
                  type: "skill",
                  subject: { kind: "source", source: installFrom },
                }),
              );
              yield* applyActivation({ type: "skill", name: FORMAT_NAME, enabled: false });
            }
            const contentBefore = contentUnder(fixture, contentRoot);
            const lockBefore = fixture.readFile("axm.lock");

            yield* applyActivation({ type: "skill", name: FORMAT_NAME, enabled: true });

            expect(fixture.readFile(`.claude/skills/${FORMAT_NAME}/SKILL.md`)).toBe(instructions);
            expect(fixture.readFile(`.agents/skills/${FORMAT_NAME}/SKILL.md`)).toBe(instructions);
            expect(contentUnder(fixture, contentRoot)).toEqual(contentBefore);
            expect(fixture.readFile("axm.lock")).toBe(lockBefore);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  for (const type of ["skill", "subagent"] as const) {
    it.effect(`re-enables a Pack-only ${type} after an explicit disable`, () => {
      const world = makeInstallWorld();
      cleanups.push(world.cleanup);
      const { workspace, registry } = world;
      const name = "review";
      if (type === "skill") registry.writeSkill(name, [{ version: "1.0.0", body: "Review." }]);
      else registry.writeSubagent(name, [{ version: "1.0.0", body: "Review." }]);
      registry.writePack("reviews", [
        { version: "1.0.0", dependencies: { [`@acme/${type}s/${name}`]: "^1.0.0" } },
      ]);
      const surface =
        type === "skill" ? `.claude/skills/${name}/SKILL.md` : `.claude/agents/${name}.md`;
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "pack",
                subject: { kind: "source", source: "@acme/packs/reviews" },
              }),
            );
            expect(workspace.exists(surface)).toBe(true);
            const accepted = workspace.readFile("axm.lock");
            const records = yield* WorkspaceRecords;

            const disabled = yield* applyActivation({ type, name, enabled: false });
            expect(disabled._tag === "Resolved" ? disabled.outcome : disabled._tag).toBe("applied");
            expect(workspace.exists(surface)).toBe(false);
            // The graph, the records, and the command agree the member is off,
            // so enabling it is a change rather than something already true.
            expect((yield* records.rows(type)).find((row) => row.name === name)).toMatchObject({
              management: "pack",
              enabled: false,
            });

            const enabled = yield* applyActivationAcceptingExecutionChanges({
              type,
              name,
              enabled: true,
            });
            expect(enabled._tag === "Resolved" ? enabled.outcome : enabled._tag).toBe("applied");
            const graph = yield* DesiredStateReader.graph;
            expect(
              graph.nodes.find((node) => node.type === type && node.name === name)?.enabled,
            ).toBe(true);
            expect((yield* records.rows(type)).find((row) => row.name === name)).toMatchObject({
              management: "pack",
              enabled: true,
            });
            expect(workspace.exists(surface)).toBe(true);
            expect(acceptedResolutions(workspace.readFile("axm.lock"))).toBe(
              acceptedResolutions(accepted),
            );
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
  }

  it.effect(
    "enabling a subagent restores compatible native output and reports unsupported targets",
    () => {
      const world = makeInstallWorld({ settings: { agents: ["claude-code", "cline"] } });
      cleanups.push(world.cleanup);
      const { workspace, registry } = world;
      registry.writeSubagent("review", [{ version: "1.0.0", body: "Review." }]);
      const profile = ".claude/agents/review.md";
      const foreignSkill = ".cline/skills/review/SKILL.md";
      workspace.writeFile(foreignSkill, "Separately authored Skill.\n");
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "subagent",
                subject: { kind: "source", source: "@acme/subagents/review" },
              }),
            );
            const projected = workspace.readFile(profile);
            expect(projected).toContain("Review.");
            yield* applyActivation({ type: "subagent", name: "review", enabled: false });
            expect(workspace.exists(profile)).toBe(false);
            const before = workspace.snapshot();
            const previewed = yield* previewActivation({
              type: "subagent",
              name: "review",
              enabled: true,
            });
            expect(previewed._tag).toBe("Resolved");
            if (previewed._tag !== "Resolved") return;
            expect(previewed.outcome).toBe("previewed");
            expect(
              previewed.operationResult.units.flatMap((unit) => unit.agentOutputStatuses ?? []),
            ).toEqual(
              expect.arrayContaining([
                expect.objectContaining({ agentId: "cline", outcome: "unsupported" }),
                expect.objectContaining({ agentId: "claude-code", mechanism: "portable" }),
              ]),
            );
            expect(workspace.snapshot()).toEqual(before);
            const applied = yield* applyActivation({
              type: "subagent",
              name: "review",
              enabled: true,
            });
            expect(applied._tag === "Resolved" ? applied.outcome : applied._tag).toBe("applied");
            expect(workspace.readFile(profile)).toBe(projected);
            expect(workspace.readFile(foreignSkill)).toBe("Separately authored Skill.\n");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("refuses enabling a subagent with no compatible target in user scope", () => {
    const world = makeInstallWorld({
      scope: "user",
      settings: {
        agents: ["cline"],
        subagents: { review: { source: "@acme/subagents/review", enabled: false } },
      },
    });
    cleanups.push(world.cleanup);
    const { workspace, registry } = world;
    registry.writeSubagent("review", [{ version: "1.0.0", body: "Review." }]);
    return workspace
      .provide(
        Effect.gen(function* () {
          const installed = yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "subagent",
              subject: { kind: "source", source: "@acme/subagents/review" },
            }),
          );
          expect(installed.units, JSON.stringify(installed)).toEqual(
            expect.arrayContaining([expect.objectContaining({ state: "committed" })]),
          );
          const before = { project: workspace.snapshot(), home: workspace.homeSnapshot() };
          const result = yield* Effect.result(
            applyActivation({ type: "subagent", name: "review", enabled: true }),
          );
          expect(JSON.stringify(result)).toContain("No configured runtime");
          expect({ project: workspace.snapshot(), home: workspace.homeSnapshot() }).toEqual(before);
          expect(workspace.exists(".cline/skills/review/SKILL.md")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "disabling an MCP connection fails when a configured agent refuses the manifest write",
    () => {
      const world = makeInstallWorld();
      cleanups.push(world.cleanup);
      const { workspace, registry } = world;
      registry.writeMcp("context", [{ version: "1.0.0" }]);
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "mcp-server",
                subject: { kind: "source", source: "@acme/mcps/context" },
              }),
            );
            const settingsBefore = workspace.readFile("axm.json");
            // The agent's native manifest can no longer be written back.
            const manifest = nodePath.join(workspace.root, ".mcp.json");
            fs.rmSync(manifest);
            fs.mkdirSync(manifest);

            const result = yield* applyActivation({
              type: "mcp-server",
              name: "context",
              enabled: false,
            }).pipe(Effect.result);

            const applied =
              Result.isSuccess(result) &&
              result.success._tag === "Resolved" &&
              result.success.outcome === "applied";
            expect(applied).toBe(false);
            expect(workspace.readFile("axm.json")).toBe(settingsBefore);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
