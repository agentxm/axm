import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import {
  archiveContents,
  makePublishWorld,
  publishDocument,
  publishFailureOf,
  requestFor,
  runPublish,
  type PublishWorld,
} from "../test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/publish/publication-gate-is-fixed",
  title: "The publication gate is fixed and ignores locally relaxed lint rules",
  statement:
    "When a selected workspace-authored extension violates the fixed publication gate, publish shall block it in preview and apply alike, shall identify the violated publication condition, and shall upload nothing, regardless of any lint rule relaxed in axm.json.",
  class: "functional",
  role: "experience",
  goals: ["trustworthy-distribution"],
  boundaryRationale:
    "Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.",
  boundary: "platform",
  methods: ["decision-table"],
  derivedFrom: ["cli/publish/preview-is-pure-and-gate-is-fixed"],
  supersedes: ["cli/publish/preview-is-pure-and-gate-is-fixed"],
  assumptions: [],
  openQuestions: [],
});

describe("The fixed publication gate", () => {
  const worlds: Array<PublishWorld> = [];
  afterEach(() => {
    for (const world of worlds.splice(0)) world.cleanup();
  });

  it.effect.each([
    {
      name: "io.github.example/context",
      remotes: [{ type: "streamable-http", url: "https://mcp.example.com" }],
      reason: "server.name",
      preview: true,
    },
    {
      name: "com.example/context",
      remotes: undefined,
      reason: "server.packages or server.remotes",
      preview: false,
    },
  ])(
    "blocks an unfinished disabled MCP package and identifies $reason",
    ({ name, remotes, reason, preview }) =>
      Effect.gen(function* () {
        const world = makePublishWorld({
          settings: { mcpServers: { context: { source: "workspace", enabled: false } } },
        });
        worlds.push(world);
        const directory = world.write("mcp-server", { name: "context" });
        fs.writeFileSync(
          nodePath.join(directory, "mcp.json"),
          JSON.stringify({
            owner: "@acme",
            type: "mcp-server",
            name: "context",
            version: "0.1.0",
            description: "Test server",
            server: { name, description: "Test server", version: "0.1.0", remotes },
          }),
        );
        const outcome = yield* world.provide(
          runPublish(requestFor(world, { types: ["mcp-server"], preview })),
        );
        expect(publishFailureOf(outcome)).toMatchObject({
          category: "validation",
          detail: expect.stringContaining(reason),
        });
        expect(world.target.storedFiles()).toEqual([]);
      }),
  );

  /**
   * The fixed gate evaluates in preview and apply alike, and configurable
   * local lint policy cannot relax it: switching the violated rule off in
   * `axm.json` changes `axm lint`, never the distribution contract.
   */
  const gateCases = [
    { label: "preview with the violated rule switched off locally", preview: true },
    { label: "apply with the violated rule switched off locally", preview: false },
  ];

  it.effect.each(gateCases)("the fixed gate blocks an ineligible skill: $label", (testCase) =>
    Effect.gen(function* () {
      const world = makePublishWorld({ settings: { skills: { review: "workspace" } } });
      worlds.push(world);
      world.write("skill", { name: "review", withoutContent: true });
      world.setLintRule("skill/skill-md-present", "off");
      const settingsBefore = JSON.stringify(world.readSettings());

      const outcome = yield* world.provide(
        runPublish(
          requestFor(world, {
            selectors: ["@acme/skills/review"],
            preview: testCase.preview,
          }),
        ),
      );

      const failure = publishFailureOf(outcome);
      expect(failure.category).toBe("validation");
      expect(failure.detail).toContain("src/SKILL.md is required");
      expect(world.target.storedFiles()).toEqual([]);
      expect(JSON.stringify(world.readSettings())).toBe(settingsBefore);
    }),
  );

  it.effect.each([
    "---\r\nname: original\r\nallowed-tools: [Read, Bash]\r\nvendor: true\r\n---\r\n# Instructions\r\n",
    "# Plain instructions\n",
    "---\nname: [unfinished\n---\n# Instructions\n",
  ])("publishes authored skills without a separate content-conformance gate: %s", (content) =>
    Effect.gen(function* () {
      const world = makePublishWorld({ settings: { skills: { review: "workspace" } } });
      worlds.push(world);
      const directory = world.write("skill", { name: "review" });
      fs.writeFileSync(nodePath.join(directory, "src", "SKILL.md"), content);
      world.setLintRule("skill/frontmatter-parseable", "error");
      world.setLintRule("skill/frontmatter-standard-valid", "error");
      const preview = yield* world.provide(
        runPublish(requestFor(world, { types: ["skill"], preview: true })),
      );
      expect(preview.disposition._tag).toBe("Completed");
      expect(world.target.storedFiles()).toEqual([]);
      const applied = yield* world.provide(
        runPublish(requestFor(world, { types: ["skill"], preview: false })),
      );
      expect(applied.disposition._tag).toBe("Completed");
      const contents = yield* archiveContents(world.archive("review"));
      expect(contents["src/SKILL.md"]).toEqual(Buffer.from(content));
      expect(fs.readFileSync(nodePath.join(directory, "src", "SKILL.md"), "utf8")).toBe(content);
    }),
  );

  for (const scenario of [
    { name: "minimal conformant OKF 0.2", invalid: undefined, minimal: true },
    { name: "conformant OKF 0.2 with provenance", invalid: undefined, minimal: false },
    { name: "bundle-escaping provenance", invalid: "escapes the Knowledge bundle", minimal: false },
    { name: "malformed YAML frontmatter", invalid: "Invalid YAML frontmatter", minimal: false },
  ]) {
    it.effect(`validates Knowledge publication: ${scenario.name}`, () =>
      Effect.gen(function* () {
        const world = makePublishWorld({
          settings: { knowledge: { platform: "workspace" } },
        });
        worlds.push(world);
        const packageRoot = world.write("knowledge", { name: "platform" });
        const concept = nodePath.join(packageRoot, "src", "architecture.md");
        const source = scenario.minimal
          ? "---\ntype: reference\ndescription: Platform architecture\ntags: [platform]\n---\n# Architecture\n"
          : scenario.invalid === "Invalid YAML frontmatter"
            ? "---\ntype: reference\ndescription: value: extra\n---\n# Architecture\n"
            : [
                "---",
                "type: reference",
                "description: Platform architecture",
                "tags: [platform]",
                "status: stable",
                "generated: { by: reference_agent/gemini-2.5-pro, at: 2026-06-20T22:53:05Z }",
                "verified: { by: human:reviewer, at: 2026-06-25T09:00:00Z }",
                "sources:",
                "  - id: adr-1",
                `    resource: ${scenario.invalid === undefined ? "./missing-adr.md" : "../outside.md"}`,
                "---",
                "# Architecture",
                "",
              ].join("\n");
        fs.writeFileSync(concept, source);

        for (const preview of [true, false]) {
          const outcome = yield* world.provide(
            runPublish(requestFor(world, { types: ["knowledge"], preview })),
          );
          expect(outcome.disposition._tag).toBe(
            scenario.invalid === undefined ? "Completed" : "Failed",
          );
          const document = publishDocument(outcome);
          if (scenario.invalid === undefined) {
            expect(document.execution.outcomes).toEqual([
              expect.objectContaining({
                id: "@acme/knowledge/platform",
                status: preview ? "pending" : "success",
              }),
            ]);
            if (!preview) {
              const contents = yield* archiveContents(
                world.archive("platform", "1.0.0", "knowledge"),
              );
              expect(contents["src/architecture.md"]).toEqual(Buffer.from(source));
            }
          } else {
            expect(JSON.stringify(document)).toContain(scenario.invalid);
            expect(world.target.storedFiles()).toEqual([]);
          }
        }
      }),
    );
  }
});
