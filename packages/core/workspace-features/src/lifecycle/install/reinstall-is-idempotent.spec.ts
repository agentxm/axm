import { fileRegistryPackagePath } from "../../testing/install-world.js";
import * as nodePath from "node:path";
import * as fs from "node:fs";
import { fromFileLocation } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";
import { installableExtensionTypes } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { defineSpecification } from "@agentxm/specification-metadata";
import { SourceHostProviders } from "@agentxm/workspace-kernel/sources";
import { PlanSources } from "@agentxm/workspace-kernel/planning";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { InstallExtensions } from "../index.js";

import { makeGitSkillRepository } from "../../testing/git-repositories.js";
import { writeLocalSkillPackage, writeMinimalPackage } from "../../testing/local-packages.js";
import { entriesUnder, localLifecycleRows, readSettings } from "./test-helpers.js";
import {
  applyInstall,
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
  previewInstall,
  type InstallWorld,
} from "../../testing/install-world.js";
import type { InstallExtensionsRequest } from "./install-extensions.js";

export const specification = defineSpecification({
  requirement: "cli/install/reinstall-is-idempotent",
  title: "Repeat installs reuse accepted content and preserve conflicting copies",
  statement:
    "At the same accepted constraint, a repeated install of a direct extension or Pack member shall report proven satisfaction as unchanged and unresolved materialization as unknown in preview, leave a satisfied installation unchanged, restore a wholly absent package only from the accepted snapshot, and refuse to replace a present partial or modified copy without altering the affected workspace state.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition"],
  boundaryRationale:
    "Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

/** Everything a repeated install must leave as it found it. */
const durableState = (world: InstallWorld) => ({
  settings: JSON.stringify(readSettings(world.workspace)),
  lock: world.workspace.readFile("axm.lock"),
  canonical: entriesUnder(world.workspace, "agent_extensions"),
  claude: entriesUnder(world.workspace, ".claude"),
  agents: entriesUnder(world.workspace, ".agents"),
  instructions: world.workspace.exists("AGENTS.md") ? world.workspace.readFile("AGENTS.md") : "",
});

/**
 * One example per install route. Each publishes or writes its fixture and
 * returns the request whose repetition must be a no-op.
 */
interface RepeatRow {
  readonly label: string;
  readonly arrange: (world: InstallWorld) => InstallExtensionsRequest;
}

const repeatRows: ReadonlyArray<RepeatRow> = [
  ...localLifecycleRows.map((row): RepeatRow => ({
    label: `a local ${row.label}`,
    arrange: (world) => {
      const source = nodePath.dirname(row.writePackage(world.workspace.root, { name: "repeat" }));
      return installRequest({ type: row.type, subject: { kind: "source", source } });
    },
  })),
  {
    label: "a Registry MCP extension",
    arrange: (world) => {
      world.registry.writeMcp("repeat", [{ version: "1.0.0" }]);
      return installRequest({
        type: "mcp-server",
        subject: { kind: "source", source: "@acme/mcps/repeat@1.0.0" },
      });
    },
  },
  {
    label: "a Registry Pack with a skill member",
    arrange: (world) => {
      world.registry.writeSkill("member", [{ version: "1.0.0", body: "Member." }]);
      world.registry.writePack("repeat", [
        { version: "1.0.0", dependencies: { "@acme/skills/member": "^1.0.0" } },
      ]);
      return installRequest({
        type: "pack",
        subject: { kind: "source", source: "@acme/packs/repeat@1.0.0" },
      });
    },
  },
];

describe("Repeat installs are safe", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(["skill", "pack"] as const)(
    "explicit %s install replays a warm accepted closure without source operations",
    (route) => {
      const world = makeInstallWorld();
      cleanups.push(world.cleanup);
      world.registry.writeSkill("member", [{ version: "1.0.0", body: "Accepted member." }]);
      world.registry.writePack("repeat", [
        { version: "1.0.0", dependencies: { "@acme/skills/member": "^1.0.0" } },
      ]);
      return world.workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstall(
              installRequest({
                type: "pack",
                subject: { kind: "source", source: "@acme/packs/repeat@^1.0.0" },
              }),
            );
            yield* applyInstall(
              installRequest({
                type: "skill",
                subject: { kind: "source", source: "@acme/skills/member@^1.0.0" },
              }),
            );
            const before = durableState(world);
            world.registry.writeSkill("member", [
              { version: "1.0.0", body: "Accepted member." },
              { version: "1.1.0", body: "New member." },
            ]);
            world.registry.writePack("repeat", [
              { version: "1.0.0", dependencies: { "@acme/skills/member": "^1.0.0" } },
              { version: "1.1.0", dependencies: {} },
            ]);
            const sources = yield* SourceHostProviders;
            const planSources = yield* PlanSources;
            const unexpected = () =>
              Effect.die(
                new Error("A warm explicit install must not consult or acquire from sources"),
              );
            const repeated = yield* applyInstall(
              installRequest({
                type: route,
                subject: {
                  kind: "source",
                  source:
                    route === "skill" ? "@acme/skills/member@^1.0.0" : "@acme/packs/repeat@^1.0.0",
                },
              }),
            ).pipe(
              Effect.provideService(SourceHostProviders, {
                ...sources,
                find: unexpected,
                resolveNamedRegistry: unexpected,
                fetch: unexpected,
              }),
              Effect.provideService(PlanSources, {
                ...planSources,
                acquire: unexpected,
                withAccess: route === "skill" ? unexpected : planSources.withAccess,
              }),
            );
            expect(deriveOperationOutcome(repeated), JSON.stringify(repeated)).toBe("no-op");
            expect(durableState(world)).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("a repeat with no admission cannot start exposing content after planning", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    world.registry.writeSkill("member", [{ version: "1.0.0", body: "Accepted member." }]);
    return world.workspace
      .provide(
        Effect.gen(function* () {
          const request = installRequest({
            type: "skill",
            subject: { kind: "source", source: "@acme/skills/member@^1.0.0" },
          });
          yield* applyInstall(request);
          const candidate = yield* InstallExtensions.prepare(request);
          fs.unlinkSync(nodePath.join(world.workspace.root, ".claude/skills/member"));
          const before = durableState(world);
          const { operationResult } = yield* InstallExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          );
          expect(deriveOperationOutcome(operationResult)).toMatch(/blocked|failed/u);
          expect(durableState(world)).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect.each(["missing-member", "changed-pack"] as const)(
    "explicit install respects the accepted closure when %s despite newer releases",
    (state) => {
      const world = makeInstallWorld();
      cleanups.push(world.cleanup);
      const dependency = { "@acme/skills/member": "^1.0.0" };
      world.registry.writeSkill("member", [{ version: "1.0.0", body: "Accepted member." }]);
      world.registry.writePack("repeat", [{ version: "1.0.0", dependencies: dependency }]);
      return world.workspace
        .provide(
          Effect.gen(function* () {
            const first = yield* applyInstall(
              installRequest({
                type: "pack",
                subject: { kind: "source", source: "@acme/packs/repeat@^1.0.0" },
              }),
            );
            expect(deriveOperationOutcome(first)).toBe("applied");
            const before = durableState(world);
            world.registry.writeSkill("member", [
              { version: "1.0.0", body: "Accepted member." },
              { version: "1.1.0", body: "New member." },
            ]);
            world.registry.writePack("repeat", [
              { version: "1.0.0", dependencies: dependency },
              { version: "1.1.0", dependencies: {} },
            ]);
            const pack = fileRegistryPackagePath(world.registry, "packs", "repeat");
            if (state === "changed-pack") {
              world.workspace.writeFile(`${pack}/pack.json`, "{}\n");
            } else {
              fs.rmSync(
                nodePath.join(
                  world.workspace.root,
                  fileRegistryPackagePath(world.registry, "skills", "member"),
                ),
                { recursive: true },
              );
            }
            const sources = yield* SourceHostProviders;
            const repeat = applyInstall(
              installRequest({ subject: { kind: "source", source: "@acme/packs/repeat@^1.0.0" } }),
            ).pipe(
              Effect.provideService(SourceHostProviders, {
                ...sources,
                find: () => Effect.die("Restoration must not resolve a newer release"),
                resolveNamedRegistry: () =>
                  Effect.die("Restoration must use the accepted Registry endpoint"),
              }),
            );
            if (state === "changed-pack") {
              const damaged = durableState(world);
              expect(yield* Effect.flip(repeat)).toMatchObject({ category: "conflict" });
              expect(durableState(world)).toEqual(damaged);
            } else {
              expect(deriveOperationOutcome(yield* repeat)).toBe("applied");
              expect(durableState(world)).toEqual(before);
            }
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("explicit install uses the accepted local copy after the source disappears", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    const source = nodePath.dirname(
      writeLocalSkillPackage(world.workspace.root, { name: "repeat" }),
    );
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstall(
            installRequest({ type: "skill", subject: { kind: "source", source } }),
          );
          const before = durableState(world);
          fs.rmSync(source, { recursive: true });
          const repeated = yield* applyInstall(
            installRequest({ subject: { kind: "source", source } }),
          );
          expect(deriveOperationOutcome(repeated), JSON.stringify(repeated)).toBe("no-op");
          expect(durableState(world)).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "explicit root install preserves an accepted Git commit after its branch advances",
    () =>
      Effect.gen(function* () {
        const world = makeInstallWorld();
        cleanups.push(world.cleanup);
        const repository = yield* makeGitSkillRepository({ name: "repeat" });
        cleanups.push(repository.cleanup);
        yield* world.workspace
          .provide(
            Effect.gen(function* () {
              yield* applyInstall(
                installRequest({
                  type: "skill",
                  subject: { kind: "source", source: repository.url },
                  names: ["repeat"],
                }),
              );
              const before = durableState(world);
              repository.advance({ name: "sibling", description: "Sibling guidance." });
              const sources = yield* SourceHostProviders;
              const planSources = yield* PlanSources;
              const unexpected = () =>
                Effect.die(new Error("Warm Git install consulted the moved source"));
              const repeated = yield* applyInstall(
                installRequest({
                  subject: { kind: "source", source: repository.url },
                  selectors: { skill: ["repeat"] },
                }),
              ).pipe(
                Effect.provideService(SourceHostProviders, {
                  ...sources,
                  find: (source, options) =>
                    source.type === "local" &&
                    source.path.startsWith(`${world.workspace.root}/agent_extensions/`)
                      ? sources.find(source, options)
                      : unexpected(),
                  fetch: unexpected,
                  resolveNamedRegistry: unexpected,
                }),
                Effect.provideService(PlanSources, {
                  ...planSources,
                  acquire: (ref) =>
                    ref.refType === "git-hosted" &&
                    ref.gitCommitSha === repository.acceptedCommit &&
                    fromFileLocation(ref.location).startsWith(
                      `${world.workspace.root}/agent_extensions/`,
                    )
                      ? planSources.acquire(ref)
                      : unexpected(),
                }),
              );
              expect(deriveOperationOutcome(repeated), JSON.stringify(repeated)).toBe("no-op");
              expect(durableState(world)).toEqual(before);
              const broad = yield* applyInstall(
                installRequest({ subject: { kind: "source", source: repository.url }, all: true }),
              );
              expect(deriveOperationOutcome(broad), JSON.stringify(broad)).toBe("applied");
              expect(world.workspace.readFile(".claude/skills/repeat/SKILL.md")).not.toContain(
                "New guidance.",
              );
              expect(world.workspace.readFile(".claude/skills/sibling/SKILL.md")).toContain(
                "Sibling guidance.",
              );
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      }),
  );

  it.effect("explicit install preserves accepted local content after its source changes", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    const source = writeLocalSkillPackage(world.workspace.root, { name: "repeat" });
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstall(
            installRequest({ type: "skill", subject: { kind: "source", source } }),
          );
          const before = durableState(world);
          fs.appendFileSync(nodePath.join(source, "src", "SKILL.md"), "\nNew source content.\n");
          const repeated = yield* applyInstall(
            installRequest({ subject: { kind: "source", source } }),
          );
          expect(deriveOperationOutcome(repeated), JSON.stringify(repeated)).toBe("no-op");
          expect(durableState(world)).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect.each(repeatRows)(
    "repeating the install of $label reports an unchanged no-op",
    (row) => {
      const world = makeInstallWorld();
      cleanups.push(world.cleanup);
      const request = row.arrange(world);
      return world.workspace
        .provide(
          Effect.gen(function* () {
            const first = yield* applyInstallAcceptingExecutionChanges(request);
            expect(deriveOperationOutcome(first)).toBe("applied");
            const before = durableState(world);
            const preview = yield* previewInstall(request);
            expect(deriveOperationOutcome(preview)).toBe("previewed");
            expect(preview.units.map((unit) => unit.proposal)).toEqual(
              preview.units.map(() => expect.stringMatching(/^(unchanged|unknown)$/u)),
            );
            expect(durableState(world)).toEqual(before);

            const repeated = yield* applyInstall(request);

            expect(deriveOperationOutcome(repeated), JSON.stringify(repeated)).toBe("no-op");
            // Every unit, including each Pack member, reports that it changed
            // nothing; the outcome is derived from those units, never decided.
            expect(repeated.units.map((unit) => ({ id: unit.id, state: unit.state }))).toEqual(
              repeated.units.map((unit) => ({ id: unit.id, state: "unchanged" })),
            );
            expect(durableState(world)).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect.each(installableExtensionTypes)(
    "a named local %s repeat preserves additions and partial copies, then restores an absent package",
    (type) => {
      const { workspace, cleanup } = makeInstallWorld();
      cleanups.push(cleanup);
      const source = writeMinimalPackage(
        nodePath.join(workspace.root, "vendor", "repeat"),
        type,
        { name: "repeat" },
        { "companion.txt": "Accepted" },
      );
      const request = installRequest({
        type,
        subject: { kind: "source", source: "./vendor/repeat" },
        names: ["repeat"],
      });
      const retained = nodePath.join(
        workspace.root,
        "agent_extensions/_local/project/vendor/repeat",
      );
      return workspace
        .provide(
          Effect.gen(function* () {
            const install = applyInstallAcceptingExecutionChanges(request);
            expect(deriveOperationOutcome(yield* install)).toBe("applied");
            const lock = workspace.readFile("axm.lock");
            const settings = workspace.readFile("axm.json");
            const hidden = nodePath.join(workspace.root, "unavailable");
            fs.renameSync(source, hidden);
            const before = workspace.snapshot();
            const installed = fs.statSync(retained).ino;
            const repeat = yield* applyInstall(request);
            expect(deriveOperationOutcome(repeat), JSON.stringify(repeat)).toBe("no-op");
            expect(workspace.snapshot()).toEqual(before);
            expect(fs.statSync(retained).ino).toBe(installed);
            fs.renameSync(hidden, source);

            const extra = nodePath.join(retained, "personal.txt");
            fs.writeFileSync(extra, "Personal notes");
            const added = workspace.snapshot();
            expect(yield* Effect.flip(install)).toMatchObject({ category: "conflict" });
            expect(workspace.snapshot()).toEqual(added);

            fs.unlinkSync(extra);
            const manifest = manifestFilenameForType(type);
            fs.unlinkSync(nodePath.join(retained, manifest));
            const partial = workspace.snapshot();
            expect(yield* Effect.flip(previewInstall(request))).toMatchObject({
              category: "conflict",
            });
            expect(yield* Effect.flip(install)).toMatchObject({ category: "conflict" });
            expect(workspace.snapshot()).toEqual(partial);

            const saved = nodePath.join(workspace.root, "saved");
            fs.renameSync(retained, saved);
            const companion = nodePath.join(source, "companion.txt");
            fs.writeFileSync(companion, "New source");
            const absent = workspace.snapshot();
            expect(yield* Effect.flip(install)).toMatchObject({ category: "conflict" });
            expect(workspace.snapshot()).toEqual(absent);
            fs.writeFileSync(companion, "Accepted");
            expect(deriveOperationOutcome(yield* install)).toBe("applied");
            expect(fs.existsSync(nodePath.join(saved, manifest))).toBe(false);
            expect(fs.readFileSync(nodePath.join(saved, "companion.txt"), "utf8")).toBe("Accepted");
            expect(fs.readFileSync(nodePath.join(retained, manifest))).toEqual(
              fs.readFileSync(nodePath.join(source, manifest)),
            );
            expect(workspace.readFile("axm.lock")).toBe(lock);
            expect(workspace.readFile("axm.json")).toBe(settings);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("a repeated locator install leaves an edited Skill body intact", () => {
    const { workspace, cleanup } = makeInstallWorld();
    cleanups.push(cleanup);
    const source = nodePath.dirname(
      writeLocalSkillPackage(workspace.root, { name: "code-review" }),
    );
    const request = installRequest({ type: "skill", subject: { kind: "source", source } });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstall(request);
          const body = "agent_extensions/_local/project/vendor/code-review/src/SKILL.md";
          workspace.writeFile(body, workspace.readFile(body) + "\nlocal edit\n");
          const before = workspace.snapshot();
          expect(yield* Effect.flip(applyInstall(request))).toMatchObject({ category: "conflict" });
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
