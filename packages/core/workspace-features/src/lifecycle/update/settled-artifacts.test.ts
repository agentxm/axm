// The artifact a unit planned settled reports, for each type it settles. It
// is kind-neutral: the canonical package path, never a native target, and no
// file count, so no tree is read to describe a unit that changes nothing.
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";

import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  gitPackagePath,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { makeGitSkillRepository } from "../../testing/git-repositories.js";
import { configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

const TYPES = ["skill", "subagent", "rule", "hook", "knowledge"] as const;

/** Where each type's native output for the configured agent lives. */
const NATIVE: Readonly<Record<(typeof TYPES)[number], string>> = {
  skill: "entry .claude/skills/steady",
  subagent: "file .claude/agents/steady.md",
  rule: "region AGENTS.md",
  hook: "hook-registrations .claude/settings.json",
  knowledge: "region AGENTS.md",
};

it.effect(
  "reports the canonical package, change, scope, version, agents and native locations of each settled type",
  () =>
    Effect.gen(function* () {
      const world = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeInstallWorld({
            settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
          }),
        ),
        (world) => Effect.sync(world.cleanup),
      );
      const remote = yield* Effect.acquireRelease(
        makeGitSkillRepository({ name: "vendored" }),
        (remote) => Effect.sync(remote.cleanup),
      );
      const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];
      const { workspace, registry } = world;
      yield* workspace.provide(
        Effect.gen(function* () {
          for (const type of TYPES) {
            if (type === "skill") registry.writeSkill("steady", accepted);
            if (type === "subagent") registry.writeSubagent("steady", accepted);
            if (type === "rule") registry.writeRule("steady", accepted);
            if (type === "hook") registry.writeHook("steady", accepted);
            if (type === "knowledge") registry.writeKnowledge("steady", accepted);
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type,
                subject: { kind: "source", source: `@acme/${toExtensionTypePlural(type)}/steady` },
              }),
            );
          }
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({ subject: { kind: "source", source: remote.url } }),
          );

          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          const steps = candidate.execution.plan.jobs.flatMap((job) => job.steps);
          expect(steps.every((step) => step.settled !== undefined)).toBe(true);
          const shapes = Object.fromEntries(
            steps.map((step) => [
              step.key,
              {
                keys: Object.keys(step.artifact ?? {}).sort(),
                change: step.artifact?.change,
                scope: step.artifact?.scope,
                // The native output the configured agent reads, by kind and path.
                native: (step.artifact?.nativeLocations ?? [])
                  .filter((location) => location.configuredConsumers.includes("claude-code"))
                  .map(
                    (location) =>
                      `${location.address.kind} ${nodePath.relative(workspace.root, location.address.path)}`,
                  ),
                path: step.artifact?.path,
                version: step.artifact?.version,
                agents: step.artifact?.agents,
                source: step.artifact?.source,
              },
            ]),
          );
          const registryShape = (type: (typeof TYPES)[number]) => ({
            keys: [
              "agentOutcomes",
              "agents",
              "change",
              "nativeLocations",
              "path",
              "scope",
              "version",
            ],
            change: "unchanged",
            scope: "project",
            native: [NATIVE[type]],
            path: fileRegistryPackagePath(registry, toExtensionTypePlural(type), "steady"),
            version: "1.0.0",
            agents: ["claude-code"],
            source: undefined,
          });
          // A kind's reason and the observation's read as separate sentences.
          expect(
            steps
              .find((step) => step.key === "subagent:steady")
              ?.artifact?.agentOutcomes?.map(({ reason }) => reason),
          ).toEqual([
            "portable implementation for steady. Selected native units match desired content; runtime selection is unverified.",
          ]);
          expect(shapes).toEqual({
            ...Object.fromEntries(TYPES.map((type) => [`${type}:steady`, registryShape(type)])),
            "skill:vendored": {
              keys: [
                "agentOutcomes",
                "agents",
                "change",
                "nativeLocations",
                "path",
                "scope",
                "source",
              ],
              change: "unchanged",
              scope: "project",
              native: ["entry .claude/skills/vendored"],
              path: gitPackagePath(remote.url, "vendor/vendored"),
              version: undefined,
              agents: ["claude-code"],
              source: {
                type: "git",
                origin: remote.url,
                directory: "vendor/vendored",
                gitTreeHash: expect.any(String),
              },
            },
          });
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);
