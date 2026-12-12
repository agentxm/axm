/**
 * A root locator install opens a path once per installable type, and those
 * probes share one broad walk of an unchanged tree and one verification of a
 * retained package. Sharing never hides a refusal the typed walk would raise,
 * and the shared readings end with the selection that made them.
 */
import { Hash } from "node:crypto";
import * as fs from "node:fs";
import * as nodePath from "node:path";

import { vi } from "vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { installableExtensionTypes } from "@agentxm/extension-model/unstable/extensions/installable-types";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { FindOptions } from "@agentxm/extension-model/unstable/sources/source-host-provider";
import {
  computeMaterializedTreeIntegrity,
  workspaceQuery,
} from "@agentxm/workspace-kernel/workspace-state";
import { findRetainedSourceComponents } from "./retained-source-components.js";
import { OperationRefused } from "@agentxm/workspace-kernel/operations";
import { SourceHostProviders, SourceNotResolvable } from "@agentxm/workspace-kernel/sources";
import { SourceHostProvidersTest } from "@agentxm/workspace-kernel/sources/testing";

import {
  writeAgentSkillDirectory,
  writeLocalHookPackage,
  writeLocalKnowledgePackage,
  writeLocalRulePackage,
  writeLocalSkillPackage,
  writeLocalSubagentPackage,
  writeMinimalPackage,
} from "../../testing/local-packages.js";
import {
  applyInstall,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../testing/install-world.js";
import { InstallExtensions } from "./install-extensions.js";
import { locatorProbeSources } from "./locator-probe-sharing.js";

const RETAINED = "agent_extensions/_local/project/source/vendor/review";

const broad = (type: FindOptions["type"]): FindOptions => ({
  type,
  names: [],
  owner: Option.none(),
  versionRange: Option.none(),
});

/** A source tree with one skill (carrying an asset) and one rule. */
const writeSource = (world: InstallWorld) => {
  const root = nodePath.join(world.workspace.root, "source");
  const skill = writeLocalSkillPackage(root, { name: "review" });
  fs.mkdirSync(nodePath.join(skill, "assets"));
  fs.writeFileSync(nodePath.join(skill, "assets", "notes.txt"), "notes\n");
  writeLocalRulePackage(root, { name: "style" });
  return { root, skill };
};

/** Run `effect` in the world over the platform services. */
const run = <A, E, R>(world: InstallWorld, effect: Effect.Effect<A, E, R>) =>
  world.workspace.provide(effect).pipe(Effect.provide(NodeServices.layer));

const locatorAll = (source: string) =>
  installRequest({ subject: { kind: "source", source }, all: true });

const retainSkill = (skill: string) =>
  applyInstall(installRequest({ type: "skill", subject: { kind: "source", source: skill } }));

/** An Agent Plugins package under `plugins/tools` with the given MCP configuration. */
const writePlugin = (root: string, mcp: unknown) => {
  const plugin = nodePath.join(root, "plugins", "tools");
  fs.mkdirSync(plugin, { recursive: true });
  fs.writeFileSync(
    nodePath.join(plugin, "plugin.json"),
    '{"$schema":"https://agent-plugins.org/schemas/1.0.0/plugin.schema.json","name":"tools"}\n',
  );
  fs.writeFileSync(nodePath.join(plugin, "mcp.json"), JSON.stringify(mcp));
};

/** A source tree offering every installable type, including plugin connections and a pack. */
const writeEveryKind = (world: InstallWorld) => {
  const root = nodePath.join(world.workspace.root, "catalog");
  writeLocalSkillPackage(root, { name: "review" });
  writeLocalSkillPackage(root, { name: "audit" });
  writeAgentSkillDirectory(root, { name: "notes" });
  writeLocalSubagentPackage(root, { name: "planner" });
  writeLocalRulePackage(root, { name: "style" });
  writeLocalHookPackage(root, { name: "guard" });
  writeLocalKnowledgePackage(root, { name: "handbook" });
  writeMinimalPackage(nodePath.join(root, "vendor", "context"), "mcp-server", { name: "context" });
  writeMinimalPackage(nodePath.join(root, "vendor", "bundle"), "pack", { name: "bundle" });
  writePlugin(root, {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: {
      search: { type: "streamable-http", url: "https://example.test/search" },
      docs: { type: "sse", url: "https://example.test/docs" },
    },
  });
  return root;
};

describe("a shared broad walk answers exactly what each typed walk would", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("serves every type's refs, in order, from one broad walk", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    const root = writeEveryKind(world);
    const local = { type: "local", path: root } as const;
    return run(
      world,
      Effect.scoped(
        Effect.gen(function* () {
          const sources = yield* SourceHostProviders;
          const shared = locatorProbeSources(sources);
          for (const type of installableExtensionTypes) {
            const typed: ReadonlyArray<ExtensionRef> = yield* sources.find(local, broad(type));
            expect(typed.length, type).toBeGreaterThan(0);
            expect(yield* shared.find(local, broad(type)), type).toEqual(typed);
          }
        }),
      ),
    );
  });

  it.effect("two locator projections reopen the source and parse only new manifest bytes", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    const source = writeSource(world);
    const manifestPath = nodePath.join(source.skill, "skill.json");
    const manifest = fs.readFileSync(manifestPath, "utf8").trim();
    return run(
      world,
      Effect.scoped(
        Effect.gen(function* () {
          const providers = yield* SourceHostProviders;
          const parse = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(JSON, "parse")),
            (spy) => Effect.sync(() => spy.mockRestore()),
          );
          const local = { type: "local", path: source.root } as const;
          const inspect = workspaceQuery(
            Effect.all(
              [
                locatorProbeSources(providers).find(local, broad("skill")),
                locatorProbeSources(providers).find(local, broad("rule")),
              ],
              { concurrency: 2 },
            ),
          );
          const parsed = (text: string) =>
            parse.mock.calls.filter(([bytes]) => bytes.trim() === text).length;
          const initial = yield* inspect;
          expect(initial[0].map((ref) => ref.name)).toEqual(["review"]);
          expect(initial[1].map((ref) => ref.name)).toEqual(["style"]);
          expect(parsed(manifest)).toBe(1);
          writeLocalRulePackage(source.root, { name: "access" });
          parse.mockClear();
          const changed = yield* inspect;
          expect(changed[0].map((ref) => ref.name)).toEqual(["review"]);
          expect(changed[1].map((ref) => ref.name).sort()).toEqual(["access", "style"]);
          expect(parsed(manifest)).toBe(0);
          writeMinimalPackage(source.skill, "skill", { name: "amended" });
          const amended = fs.readFileSync(manifestPath, "utf8").trim();
          parse.mockClear();
          const edited = yield* inspect;
          expect(edited[0].map((ref) => ref.name)).toEqual(["amended"]);
          expect(parsed(amended)).toBe(1);
          expect(parsed(manifest)).toBe(0);
        }),
      ),
    );
  });
});

describe("locator probes keep the refusals of their own readings", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("falls back only on expected refusals and preserves mixed failures", () =>
    Effect.gen(function* () {
      const rejected = Cause.fail(
        new SourceNotResolvable({ category: "validation", detail: "invalid source" }),
      );
      const defect = Cause.die(new Error("provider invariant"));
      const interrupted = Cause.interrupt();
      const providers = yield* SourceHostProviders;
      const probe = (cause: typeof rejected) =>
        locatorProbeSources({
          ...providers,
          find: (_source, options) =>
            options.type === "*" ? Effect.failCause(cause) : Effect.succeed([]),
        }).find({ type: "local", path: "source" }, broad("skill"));

      expect(yield* probe(rejected)).toEqual([]);
      for (const cause of [
        defect,
        interrupted,
        Cause.combine(rejected, defect),
        Cause.combine(rejected, interrupted),
      ]) {
        const result = yield* Effect.exit(probe(cause));
        expect(result._tag).toBe("Failure");
        if (result._tag === "Failure") expect(result.cause.reasons).toEqual(cause.reasons);
      }
    }).pipe(Effect.provide(SourceHostProvidersTest())),
  );

  it.effect("fails on a duplicate identity within one type as that type's probe alone does", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    const source = writeSource(world);
    writeMinimalPackage(nodePath.join(source.root, "copies", "style"), "rule", { name: "style" });
    return run(
      world,
      Effect.gen(function* () {
        const typed = yield* Effect.flip(
          InstallExtensions.select(
            installRequest({
              type: "rule",
              subject: { kind: "source", source: source.root },
              all: true,
            }),
          ),
        );
        const located = yield* Effect.flip(InstallExtensions.select(locatorAll(source.root)));
        expect(located).toBeInstanceOf(OperationRefused);
        expect(located).toEqual(typed);
        expect(located).toMatchObject({
          category: "network",
          detail: "Failed to discover extensions",
        });
      }),
    );
  });

  it.effect("verifies a retained package afresh on the next selection", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    const source = writeSource(world);
    const retained = nodePath.join(world.workspace.root, RETAINED);
    return run(
      world,
      Effect.gen(function* () {
        yield* retainSkill(source.skill);
        const accepted = (yield* computeMaterializedTreeIntegrity(retained)).split(":").at(-1);
        const digest = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "digest")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const completed = (value: string | undefined) =>
          digest.mock.results.filter((result) => result.type === "return" && result.value === value)
            .length;
        const matches = yield* workspaceQuery(
          Effect.all(
            [
              findRetainedSourceComponents({ type: "local", path: source.root }, "skill"),
              findRetainedSourceComponents({ type: "local", path: source.root }, "rule"),
            ],
            { concurrency: 2 },
          ),
        );
        expect(matches[0].map((ref) => ref.name)).toEqual(["review"]);
        expect(matches[1]).toEqual([]);
        expect(completed(accepted)).toBe(1);
        digest.mockClear();
        yield* InstallExtensions.select(locatorAll(source.root));
        expect(completed(accepted)).toBe(1);

        fs.writeFileSync(nodePath.join(retained, "assets", "notes.txt"), "edited\n");
        fs.writeFileSync(nodePath.join(source.skill, "assets", "notes.txt"), "edited\n");
        const changed = (yield* computeMaterializedTreeIntegrity(retained)).split(":").at(-1);
        expect(changed).not.toEqual(accepted);
        digest.mockClear();
        const failure = yield* Effect.flip(InstallExtensions.select(locatorAll(source.root)));
        expect(completed(changed)).toBe(1);
        expect(completed(accepted)).toBe(0);
        expect(failure).toBeInstanceOf(OperationRefused);
        expect(failure).toMatchObject({
          category: "conflict",
          detail: expect.stringContaining(`The retained package at ${retained} has changed.`),
        });
      }).pipe(Effect.scoped),
    );
  });
});
