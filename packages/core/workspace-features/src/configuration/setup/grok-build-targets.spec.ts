import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { defineSpecification } from "@agentxm/specification-metadata";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { makeSetupFixture, runSetup } from "./test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/setup/distinguishes-grok-build-targets",
  title: "Grok Build Desktop and CLI are separate installation choices",
  statement:
    "AXM shall keep cursor and grok-cli independently selectable as Grok Build Desktop and CLI, honor explicit choices, detect the CLI by grok or its selected user configuration, and infer Desktop from grok-build, Cursor configuration or a corroborated legacy installation while treating the unified CLI's agent and cursor-agent aliases alone as insufficient evidence. A nonempty GROK_HOME selects the CLI user root relative to the launch directory when needed. User setup shall distinguish available subagent destinations and Desktop hook and MCP writers from read-only CLI configuration.",
  class: "functional",
  role: "experience",
  goals: ["agent-interoperability", "workspace-intent-fidelity"],
  boundary: "platform",
  boundaryRationale:
    "Initialization reads native files in temporary homes and queries a controlled executable inventory without launching installed software.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const desktop = { id: "cursor", name: "Grok Build Desktop" };
const cli = { id: "grok-cli", name: "Grok Build CLI" };
const aliases = ["agent", "cursor-agent"];
const desktopConfig = { ".cursor/permissions.json": "{}" };
const legacy = { ".local/share/cursor-agent/versions/old/cursor-agent": "" };

describe("Grok Build initialization", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("reports user destinations separately for Desktop and CLI", () => {
    const fixture = makeSetupFixture({});
    cleanups.push(fixture.cleanup);
    return fixture
      .provide(
        Effect.gen(function* () {
          const { outcome } = yield* runSetup({
            projectRoot: decodeAbsolutePathSync(fixture.root),
            scope: "user",
            scopeExplicit: true,
            preview: true,
            agents: ["cursor", "grok-cli"],
            nonInteractive: true,
            telemetryEnabled: false,
          });
          for (const [type, desktopStatus, cliStatus] of [
            ["skill", "supported", "supported"],
            ["subagent", "supported", "supported"],
            ["mcp-server", "supported", "unsupported"],
            ["hook", "supported", "unsupported"],
            ["rule", "project-only", "refused"],
          ] as const) {
            const category = outcome.scopeSupport.find((item) => item.type === type);
            expect(category?.outcomes).toEqual(
              expect.arrayContaining([
                expect.objectContaining({ agentId: "cursor", status: desktopStatus }),
                expect.objectContaining({ agentId: "grok-cli", status: cliStatus }),
              ]),
            );
          }
        }),
      )
      .pipe(Effect.provide(NativePlatformTest));
  });

  for (const [scenario, installedExecutables, homeFiles, expected] of [
    ["Desktop configuration", [], desktopConfig, [desktop]],
    ["Desktop before first launch", ["grok-build"], {}, [desktop]],
    ["both launchers before first launch", ["grok-build", "grok", ...aliases], {}, [desktop, cli]],
    ["CLI", ["grok"], {}, [cli]],
    ["CLI configuration", [], { ".grok/config.toml": "" }, [cli]],
    ["unified CLI with aliases", ["grok", ...aliases], {}, [cli]],
    ["legacy Cursor CLI", aliases, legacy, [desktop]],
    ["Desktop and unified CLI", ["grok", ...aliases], desktopConfig, [desktop, cli]],
    ["legacy Cursor CLI and Grok CLI", ["grok", ...aliases], legacy, [desktop, cli]],
    ["ambiguous aliases", aliases, {}, []],
    ["unqualified cursor-agent", ["cursor-agent"], {}, []],
    ["generic agent", ["agent"], {}, []],
    ["neither", [], {}, []],
  ] as const) {
    it.effect(`previews only corroborated targets for ${scenario}`, () => {
      const fixture = makeSetupFixture({ homeFiles, installedExecutables });
      cleanups.push(fixture.cleanup);
      const before = fixture.homeSnapshot();
      return fixture
        .provide(
          Effect.gen(function* () {
            const { outcome } = yield* runSetup({
              projectRoot: decodeAbsolutePathSync(fixture.root),
              scope: "user",
              scopeExplicit: true,
              preview: true,
              nonInteractive: true,
              telemetryEnabled: false,
            });
            expect(outcome.agents).toEqual(expected);
            if (expected.length === 0)
              expect(outcome.previewDefaults?.agents).toBe("choice-required");
            expect(fixture.homeSnapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest));
    });
  }

  for (const selection of [[desktop], [cli], [desktop, cli]]) {
    it.effect(
      `keeps explicit membership for ${selection.map(({ id }) => id).join(" and ")}`,
      () => {
        const fixture = makeSetupFixture({
          installedExecutables: ["grok", ...aliases],
          files: { ".cursor/permissions.json": "{}", ".grok/config.toml": "" },
        });
        cleanups.push(fixture.cleanup);
        const agents = selection.map(({ id }) => id);
        return fixture
          .provide(
            Effect.gen(function* () {
              const { outcome } = yield* runSetup({
                projectRoot: decodeAbsolutePathSync(fixture.root),
                scope: "project",
                scopeExplicit: true,
                agents,
                yes: true,
                nonInteractive: true,
                telemetryEnabled: false,
              });
              expect(outcome.agents).toEqual(selection);
              expect(JSON.parse(fixture.readFile("axm.json"))).toMatchObject({ agents });
            }),
          )
          .pipe(Effect.provide(NativePlatformTest));
      },
    );
  }
});
