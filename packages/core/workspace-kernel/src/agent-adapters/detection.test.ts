/**
 * Tests for structured agent detection.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as path from "node:path";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as ConfigProvider from "effect/ConfigProvider";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import {
  AgentDetectionRoots,
  AgentExecutableResolver,
  detectAgentScopeResults,
  detectAgentScopes,
} from "./detection.js";
import type { AgentDescriptor } from "@agentxm/extension-model/unstable/agents/types";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";

const testProjectDir = "/tmp/test-project";

const createMockFileSystem = (existingPaths: Set<string>) =>
  Layer.effect(
    FileSystem.FileSystem,
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      return {
        ...fileSystem,
        exists: (target: string) => Effect.succeed(existingPaths.has(target)),
      } satisfies FileSystem.FileSystem;
    }),
  ).pipe(Layer.provideMerge(NodeServices.layer));

const provideDetectionLayer = <A, E>(
  effect: Effect.Effect<A, E, FileSystem.FileSystem | Path.Path>,
  existingPaths: Set<string>,
) =>
  effect.pipe(
    Effect.provide(
      Layer.mergeAll(
        createMockFileSystem(existingPaths),
        Layer.succeed(AgentExecutableResolver, { exists: () => Effect.succeed(false) }),
      ),
    ),
  );

const syntheticAgent = (detection: AgentDescriptor["detection"]): AgentDescriptor => ({
  id: "codex",
  name: "Synthetic Agent",
  skills: {
    locations: [
      {
        scope: "project",
        root: "project",
        path: ".agents/skills",
        shape: "directory",
        role: "primary",
        status: "canonical",
        applicability: { kind: "always" },
        provenance: { kind: "capability-sources" },
      },
    ],
    scopes: ["project"],
    writerSupported: true,
  },
  detection,
});

describe("detectAgentScopes", () => {
  it.effect("uses only the selected Grok CLI home as configuration evidence", () =>
    Effect.gen(function* () {
      const home = path.resolve(testProjectDir, "home");
      const selected = path.join(home, "alternate");
      const detect = (directory: string, grokHome = selected) =>
        provideDetectionLayer(
          detectAgentScopes(AGENT_DESCRIPTORS["grok-cli"], testProjectDir),
          new Set([path.join(directory, "config.toml")]),
        ).pipe(
          Effect.provideService(AgentDetectionRoots, {
            home,
            configHome: path.join(home, ".config"),
          }),
          Effect.provide(
            ConfigProvider.layer(ConfigProvider.fromEnv({ env: { GROK_HOME: grokHome } })),
          ),
        );
      expect((yield* detect(selected)).user).toBe(true);
      expect((yield* detect(path.join(home, ".grok"))).user).toBe(false);
      expect((yield* detect(path.resolve("alternate"), "alternate")).user).toBe(true);
      expect((yield* detect(selected, "alternate")).user).toBe(false);
      expect((yield* detect(path.join(home, ".grok"), "")).user).toBe(true);
    }),
  );

  it.effect("requires two corroborating supporting or ambiguous markers", () =>
    Effect.gen(function* () {
      const agent = syntheticAgent({
        project: {
          markers: [
            { kind: "file", path: "AGENTS.md", signal: "ambiguous", note: null },
            { kind: "file", path: ".sample/config.json", signal: "supporting", note: null },
          ],
        },
        user: { markers: [] },
      });

      const oneMarker = yield* provideDetectionLayer(
        detectAgentScopes(agent, testProjectDir),
        new Set([path.join(testProjectDir, "AGENTS.md")]),
      );
      const twoMarkers = yield* provideDetectionLayer(
        detectAgentScopes(agent, testProjectDir),
        new Set([
          path.join(testProjectDir, "AGENTS.md"),
          path.join(testProjectDir, ".sample/config.json"),
        ]),
      );

      expect(oneMarker.project).toBe(false);
      expect(twoMarkers.project).toBe(true);
    }),
  );
});

describe("detectAgentScopeResults", () => {
  it.effect("detects every agent that declares a present shared marker", () =>
    Effect.gen(function* () {
      const result = yield* provideDetectionLayer(
        detectAgentScopeResults(testProjectDir),
        new Set([path.join(testProjectDir, ".qoder")]),
      );

      expect(result.map(({ agent, project, user }) => ({ id: agent.id, project, user }))).toEqual([
        { id: "qoder", project: true, user: false },
        { id: "qoder-cn", project: true, user: false },
      ]);
    }),
  );
});
