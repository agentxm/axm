import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { DesiredStateReader } from "@agentxm/workspace-kernel/workspace-state";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import {
  fileRegistryPackagePath,
  makeInstallWorld,
  applyInstall,
  installRequest,
} from "../../testing/install-world.js";
import {
  applyUpdate,
  previewUpdate,
  targetedUpdateRequest,
  expectResolved,
} from "./test-helpers.js";
import { makeLifecycleFixture } from "../testing.js";
import { resolveConfiguredUpdateSelection } from "./selector.js";

export const specification = defineSpecification({
  requirement: "cli/update/selects-configured-sources",
  title: "Update selects configured declarations within a bound identity",
  statement:
    "A typed update shall intersect its exact source selector with the union of distinct local names and globs, selecting only enabled direct declarations with a package source before expanding shared ownership and dependencies. It shall bind a selector once per invocation. Registry identity includes the effective endpoint and fully qualified name. A root update shall reject a local MCP connection label with guidance to preview the typed update, follow the bound endpoint for a Registry identity and refuse to substitute another Registry or replace a non-Registry source. A Git selector shall match only the same repository and every specified package path and ref, with each omitted component unconstrained. Invalid or unbound selectors shall fail distinctly from a valid empty selection. Neither preview nor execution shall acquire or change unrelated packages.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "Production source resolution and the desired graph consume the settings of a temporary workspace, with a counted Registry binding.",
  methods: ["decision-table", "example"],
  derivedFrom: ["source-resolution/locator-grammar-is-stable"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const select = (source: string, nameFilters: ReadonlyArray<string> = []) =>
  resolveConfiguredUpdateSelection({
    resourceType: "skill",
    source: Option.some(source),
    nameFilters,
  });

describe(specification.title, () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("intersects path, ref and local name filters without acquiring the repository", () => {
    const repo = "git://git.example.test/example.git";
    const workspace = makeLifecycleFixture({
      settings: {
        agents: [],
        skills: {
          sibling: { source: repo + "#axm:path=skills/two&ref=main" },
          other: { source: "git://git.example.test/other.git#axm:path=skills/one&ref=main" },
          release: { source: repo + "#axm:path=skills/one&ref=release" },
          primary: { source: repo + "#axm:path=skills/one&ref=main" },
          root: { source: repo },
          disabled: { source: repo, enabled: false },
        },
      },
    });
    cleanups.push(workspace.cleanup);
    return workspace
      .provide(
        Effect.gen(function* () {
          for (const { suffix, filters, expected } of [
            { suffix: "", filters: [], expected: ["primary", "release", "root", "sibling"] },
            { suffix: "#main", filters: [], expected: ["primary", "sibling"] },
            { suffix: "#axm:path=skills%2Fone", filters: [], expected: ["primary", "release"] },
            { suffix: "#axm:ref=main&path=skills/one", filters: [], expected: ["primary"] },
            {
              suffix: "#axm:path=skills/one",
              filters: ["p*", "sibling", "primary", "p*"],
              expected: ["primary"],
            },
            {
              suffix: "#axm:path=skills/one",
              filters: ["primary", "sibling", "p*"],
              expected: ["primary"],
            },
          ]) {
            expect(yield* select(repo + suffix, filters), suffix).toEqual({
              _tag: "Names",
              names: expected,
            });
          }
          expect((yield* select(repo + "#unknown"))._tag).toBe("NoMatch");
          expect((yield* select(repo + "#axm:path=skills/one", ["sibling"]))._tag).toBe("NoMatch");
          expect((yield* Effect.flip(select(repo + "#axm:unknown=value")))._tag).toBe(
            "SourceSyntaxInvalid",
          );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  for (const count of [1, 32]) {
    it.effect(
      `binds one Registry selector once for ${count} declarations, honoring aliases, endpoints and owners`,
      () => {
        const workspace = makeLifecycleFixture({
          settings: {
            agents: [],
            defaultRegistry: "corp",
            sources: [
              { name: "corp", type: "registry", location: "https://corp.example.test" },
              { name: "alias", type: "registry", location: "https://corp.example.test" },
              { name: "other", type: "registry", location: "https://other.example.test" },
            ],
            skills: Object.fromEntries(
              Array.from({ length: count }, (_, i) => [
                `local-${i}`,
                {
                  source:
                    i === 0
                      ? "alias:@acme/skills/x"
                      : i % 2 === 0
                        ? "other:@acme/skills/x"
                        : "corp:@other/skills/x",
                },
              ]),
            ),
          },
        });
        cleanups.push(workspace.cleanup);
        return workspace
          .provide(
            Effect.gen(function* () {
              const reader = yield* DesiredStateReader;
              const state = yield* reader.evaluate();
              const corp = state.inputs.registryEndpoints["corp"];
              if (corp === undefined)
                throw new Error("Expected configured corporate Registry endpoint");
              for (const spelling of ["@acme/skills/x", "corp:@acme/skills/x"]) {
                let reads = 0;
                const result = yield* select(spelling).pipe(
                  Effect.provideService(DesiredStateReader, {
                    ...reader,
                    evaluate: () =>
                      Effect.succeed({
                        ...state,
                        inputs: {
                          ...state.inputs,
                          registryEndpoints: {
                            ...state.inputs.registryEndpoints,
                            get corp() {
                              reads++;
                              return corp;
                            },
                          },
                        },
                      }),
                  }),
                );
                expect(result).toEqual({ _tag: "Names", names: ["local-0"] });
                expect(reads).toBe(1);
              }
              expect((yield* Effect.flip(select("missing:@acme/skills/x")))._tag).toBe(
                "SourceHostNotConfigured",
              );
              expect((yield* Effect.flip(select("x*")))._tag).toBe("SourceSyntaxInvalid");
              expect((yield* select("@acme/skills/absent"))._tag).toBe("NoMatch");
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      },
    );
  }

  it.effect(
    "uses the declaration's endpoint for a root FQN even when the default offers a newer same-named package",
    () => {
      const registry = makeFileRegistry();
      const other = makeFileRegistry();
      const fqn = "@acme/skills/review";
      const first = { version: "1.0.0", body: "Original." };
      registry.writeSkill("review", [first]);
      other.writeSkill("review", [{ version: "9.0.0", body: "Other Registry." }]);
      const { workspace, cleanup } = makeInstallWorld({
        registry,
        settings: {
          defaultRegistry: "other",
          sources: [registry.source, { ...other.source, name: "other" }],
        },
      });
      cleanups.push(cleanup, registry.cleanup, other.cleanup);
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstall(
              installRequest({
                subject: { kind: "source", source: registry.source.name + ":" + fqn },
              }),
            );
            registry.writeSkill("review", [first, { version: "1.1.0", body: "New." }]);
            const before = workspace.snapshot();
            const request = targetedUpdateRequest({ source: fqn });
            const preview = expectResolved(yield* previewUpdate(request));
            expect(preview.units).toMatchObject([
              {
                proposal: "updated",
                artifact: { path: fileRegistryPackagePath(registry, "skills", "review") + "/src" },
              },
            ]);
            expect(workspace.snapshot()).toEqual(before);
            const applied = expectResolved(yield* applyUpdate(request));
            expect(applied.units).toMatchObject([
              {
                proposal: "updated",
                artifact: { path: fileRegistryPackagePath(registry, "skills", "review") + "/src" },
              },
            ]);
            expect(workspace.readFile("axm.lock")).toContain("1.1.0");
            expect(workspace.readFile("axm.lock")).not.toContain("9.0.0");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("matches only package-backed MCP connections in globs and source filters", () => {
    const workspace = makeLifecycleFixture({
      settings: {
        agents: [],
        defaultRegistry: "corp",
        sources: [{ name: "corp", type: "registry", location: "https://corp.example.test" }],
        mcpServers: {
          remote: { source: "@acme/mcps/context" },
          local: { connection: { transport: "stdio", command: "node" } },
          preference: { enabled: true },
          disabled: { source: "@acme/mcps/other", enabled: false },
        },
      },
    });
    cleanups.push(workspace.cleanup);
    return workspace
      .provide(
        Effect.gen(function* () {
          const selectMcp = (nameFilters: ReadonlyArray<string>, source?: string) =>
            resolveConfiguredUpdateSelection({
              resourceType: "mcp-server",
              source: Option.fromUndefinedOr(source),
              nameFilters,
            });
          const remoteOnly = { _tag: "Names", names: ["remote"] };
          expect(yield* selectMcp(["*"])).toEqual(remoteOnly);
          expect(yield* selectMcp(["local", "*"], "@acme/mcps/context")).toEqual(remoteOnly);
          expect((yield* selectMcp(["loc*"]))._tag).toBe("NoMatch");
          const refusal = yield* Effect.flip(
            previewUpdate(targetedUpdateRequest({ source: "mcps/local" })),
          );
          expect(refusal).toMatchObject({
            category: "usage",
            suggestions: [{ invocation: { command: ["mcps", "update"] } }],
          });
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
