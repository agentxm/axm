import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach } from "vitest";

import { AGENT_IDS } from "@agentxm/extension-model/unstable/agent-capabilities/identity";

import { listConfiguredAgents } from "./configure-agents.js";
import { makeConfigurationFixture, type ConfigurationFixture } from "../testing.js";

export const specification = defineSpecification({
  requirement: "cli/agents/list/reports-configured-detected-and-available-agents",
  title: "Agent inventory distinguishes configuration from detection",
  statement:
    "When a person lists coding agents, AXM shall distinguish configured membership from project and workstation evidence, identify their catalog lifecycle using the published lifecycle vocabulary, report instruction health from the shared instruction-status vocabulary or manual management for configured agents and null for unconfigured agents, show their union by default, and restrict the results to detected agents or include every catalog agent and distinguish configurable from hosted agents when the respective selection is requested; combined filters shall show detected agents from the whole catalog. Shared Google customization files alone shall not establish the presence of any particular Google client.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics"],
  boundaryRationale:
    "Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [
    "packages/core/workspace-features/src/configuration/membership/configure-agents.ts",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Agent inventory selection", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const fixtureWith = (agents: ReadonlyArray<string>): ConfigurationFixture => {
    const fixture = makeConfigurationFixture({ settings: { agents: [...agents] } });
    cleanups.push(fixture.cleanup);
    return fixture;
  };

  for (const selection of ["default", "detected", "available"] as const)
    it.effect(`reports ${selection} agents from real workspace state`, () => {
      const fixture = fixtureWith(["claude-code"]);
      fs.mkdirSync(path.join(fixture.root, ".cursor"));
      const before = fixture.snapshot();
      return fixture
        .provide(
          Effect.gen(function* () {
            const inventory = yield* listConfiguredAgents({
              detected: selection === "detected",
              available: selection === "available",
            });

            expect(inventory.configured).toEqual(["claude-code"]);
            expect(inventory.detected).toContain("cursor");
            const expected =
              selection === "default"
                ? ["claude-code", "cursor"]
                : selection === "detected"
                  ? ["cursor"]
                  : [...AGENT_IDS];
            expect(inventory.items.map((item) => item.id).sort()).toEqual(expected.sort());
            expect(inventory.count).toBe(expected.length);
            if (selection === "available") {
              expect(inventory.items.find((item) => item.id === "chatgpt")).toMatchObject({
                kind: "hosted",
                configured: false,
                projectDetected: false,
                userDetected: false,
                instructions: null,
              });
              expect(inventory.items.find((item) => item.id === "codex")).toMatchObject({
                kind: "configurable",
              });
            }
            expect(inventory.items.find((item) => item.id === "cursor")).toMatchObject({
              configured: false,
              projectDetected: true,
              userDetected: false,
              instructions: null,
            });
            if (selection !== "detected")
              expect(inventory.items.find((item) => item.id === "claude-code")).toMatchObject({
                configured: true,
                projectDetected: false,
                userDetected: false,
                instructions: "manual",
              });
            expect(fixture.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });

  for (const [label, homeFiles, installedExecutables, expected] of [
    ["shared files alone", {}, [], []],
    ["App data", { ".gemini/antigravity/state": "" }, [], ["antigravity"]],
    ["CLI data", { ".gemini/antigravity-cli/settings.json": "{}" }, [], ["antigravity-cli"]],
    ["CLI executable", {}, ["agy"], ["antigravity-cli"]],
    [
      "App and CLI",
      { ".gemini/antigravity/state": "" },
      ["agy"],
      ["antigravity", "antigravity-cli"],
    ],
    ["Gemini settings", { ".gemini/settings.json": "{}" }, [], ["gemini-cli"]],
  ] as const) {
    it.effect(`identifies the installed Google clients with ${label}`, () => {
      const fixture = makeConfigurationFixture({
        settings: { agents: [] },
        files: { ".agents/mcp_config.json": "{}", ".agents/hooks.json": "{}" },
        homeFiles: {
          ".gemini/config/mcp_config.json": "{}",
          ".gemini/config/hooks.json": "{}",
          ".gemini/config/skills/shared/SKILL.md": "# Shared",
          ...homeFiles,
        },
        installedExecutables,
      });
      cleanups.push(fixture.cleanup);
      return fixture
        .provide(
          Effect.gen(function* () {
            const inventory = yield* listConfiguredAgents({ detected: true });
            expect(
              inventory.detected
                .filter((id) => ["antigravity", "antigravity-cli", "gemini-cli"].includes(id))
                .sort(),
            ).toEqual(expected);
            for (const id of expected)
              expect(inventory.items.find((item) => item.id === id)).toMatchObject({
                configured: false,
                projectDetected: false,
                userDetected: true,
              });
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
  }

  it.effect("keeps workstation evidence independent of generated project directories", () => {
    const fixture = makeConfigurationFixture({
      settings: { agents: ["claude-code"] },
      installedExecutables: ["gemini"],
    });
    cleanups.push(fixture.cleanup);
    return fixture
      .provide(
        Effect.gen(function* () {
          const before = yield* listConfiguredAgents({ available: true, detected: true });
          expect(before.items.find((row) => row.id === "gemini-cli")).toMatchObject({
            configured: false,
            projectDetected: false,
            userDetected: true,
          });
          expect(before.items.some((row) => row.id === "opencode")).toBe(false);
          fs.mkdirSync(path.join(fixture.root, ".opencode"));
          const after = yield* listConfiguredAgents();
          expect(after.items.find((row) => row.id === "opencode")).toMatchObject({
            projectDetected: true,
            userDetected: false,
          });
          expect(after.detected).toContain("gemini-cli");
          expect(after.detected).toContain("opencode");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  // The setup guidance an empty inventory carries is rendering, and is
  // observed beside the renderer in apps/cli/src/root/agents/list.test.ts.
  it.effect("reports an empty inventory", () => {
    const fixture = fixtureWith([]);
    return fixture
      .provide(
        Effect.gen(function* () {
          const inventory = yield* listConfiguredAgents();

          expect(inventory.items).toEqual([]);
          expect(inventory.count).toBe(0);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("reports configured retired agents with their lifecycle status", () => {
    const fixture = fixtureWith(["gemini-cli", "roo"]);
    return fixture
      .provide(
        Effect.gen(function* () {
          const inventory = yield* listConfiguredAgents();

          expect(inventory.items).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ id: "gemini-cli", configured: true, lifecycle: "active" }),
              expect.objectContaining({ id: "roo", configured: true, lifecycle: "retired" }),
            ]),
          );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  for (const sharedFile of ["AGENTS.md", ".mcp.json"] as const)
    it.effect(`does not attribute a shared ${sharedFile} to a coding agent`, () => {
      const fixture = fixtureWith([]);
      fixture.writeFile(
        sharedFile,
        sharedFile === "AGENTS.md" ? "Shared authored instructions.\n" : '{"mcpServers":{}}\n',
      );
      return fixture
        .provide(
          Effect.gen(function* () {
            const before = fixture.snapshot();

            const sharedOnly = yield* listConfiguredAgents({ detected: true });

            expect(sharedOnly.detected).toEqual([]);
            expect(sharedOnly.items).toEqual([]);
            expect(fixture.snapshot()).toEqual(before);

            fs.mkdirSync(path.join(fixture.root, ".claude"));
            const corroborated = fixture.snapshot();

            const specificEvidence = yield* listConfiguredAgents({ detected: true });

            expect(specificEvidence.detected).toEqual(["claude-code"]);
            expect(specificEvidence.items).toEqual([
              expect.objectContaining({
                id: "claude-code",
                configured: false,
                projectDetected: true,
                userDetected: false,
              }),
            ]);
            expect(fixture.snapshot()).toEqual(corroborated);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
});
