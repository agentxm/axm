import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import { extensionRefName } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  deriveOperationOutcome,
  acquisitionRefsForStep,
  warningText,
} from "@agentxm/workspace-kernel/operations";
import { PlanSources } from "@agentxm/workspace-kernel/planning";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { previewPlanExecution } from "@agentxm/workspace-kernel/operations";

import {
  applyInstall,
  applyInstallAcceptingExecutionChanges,
  installRequest,
  fileRegistryPackagePath,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { makeGitSkillRepository, serveBareRepository } from "../../testing/git-repositories.js";
import { writeLocalRulePackage, writeLocalSkillPackage } from "../../testing/local-packages.js";
import { makeLifecycleFixture } from "../testing.js";
import {
  applyUpdate,
  configuredUpdateRequest,
  expectResolved,
  previewUpdate,
} from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

export const specification = defineSpecification({
  requirement: "cli/update/settles-current-entries-before-apply",
  title: "Update reports unchanged resolutions without inspecting installed outputs",
  statement:
    "Update and preview shall settle matching constraints, bindings, accepted identity and dependencies as unchanged without installation, exposure, inspection, repair or repeated install diagnostics, permit HTTP content comparison only when metadata cannot establish identity and never accept incomplete comparisons, report workspace-authoritative entries and pinned selectors as unchanged without claiming installed output, skip inline MCP entries as not applicable, retain selection warnings and refusals and plan material changes with all affected owners and dependencies.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundary: "platform",
  boundaryRationale:
    "Production lifecycle, acquisition and settlement services read and mutate a native temporary workspace installed from a file Registry, a locally served Git repository and an in-memory HTTP client; accepted rows, canonical packages and native projections are observed on disk.",
  methods: ["example"],
  derivedFrom: ["cli/update/advances-resolution-within-intent"],
  supersedes: ["workspace/reconciliation/settled-installs-agree-with-install-preflight"],
  assumptions: [],
  openQuestions: [],
});

/**
 * Installed entries; the steady ones and the deprecated one stay current
 * while the others advance or drift.
 */
const ENTRIES = [
  { type: "skill", name: "steady" },
  { type: "skill", name: "deprecated" },
  { type: "skill", name: "advancing" },
  { type: "skill", name: "drifted" },
  { type: "rule", name: "steady" },
  { type: "knowledge", name: "steady" },
] as const;

const STEADY = ["skill:steady", "skill:deprecated", "rule:steady", "knowledge:steady"];

it.effect(
  "keeps workspace authority and distinguishes inline configuration in preview and apply",
  () => {
    const { workspace, cleanup } = makeInstallWorld({
      settings: {
        owner: "@acme",
        agents: [],
        skills: { review: "workspace" },
        knowledge: { handbook: "workspace" },
        packs: { toolkit: "workspace" },
        mcpServers: {
          demo: { connection: { transport: "stdio", command: "node", args: ["server.js"] } },
        },
      },
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          const before = workspace.snapshot();
          const request = configuredUpdateRequest({});
          const preview = expectResolved(yield* previewUpdate(request));
          expect(workspace.snapshot()).toEqual(before);
          expect(Object.fromEntries(preview.units.map((unit) => [unit.id, unit.proposal]))).toEqual(
            {
              "skill:review": "unchanged",
              "knowledge:handbook": "unchanged",
              "pack:toolkit": "unchanged",
              "not-applicable:mcp-server:demo": "not-applicable",
            },
          );

          const applied = expectResolved(yield* applyUpdate(request));
          expect(deriveOperationOutcome(applied)).toBe("no-op");
          expect(applied.units.map(({ id, state, message }) => [id, state, message])).toEqual(
            preview.units.map(({ id, proposal, message }) => [
              id,
              proposal === "not-applicable" ? "skipped" : proposal,
              message,
            ]),
          );
          for (const unit of [...preview.units, ...applied.units]) {
            expect(unit.artifact).toBeUndefined();
          }
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
);

it.effect(
  "advances only the selected change and leaves unrelated output drift for sync",
  () => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];
    return workspace
      .provide(
        Effect.gen(function* () {
          for (const { type, name } of ENTRIES) {
            if (type === "skill") registry.writeSkill(name, accepted);
            if (type === "rule") registry.writeRule(name, accepted);
            if (type === "knowledge") registry.writeKnowledge(name, accepted);
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type,
                subject: { kind: "source", source: `@acme/${toExtensionTypePlural(type)}/${name}` },
              }),
            );
          }
          const deprecatedIndex = nodePath.join(
            registry.root,
            "extensions/@acme/skills/deprecated/index.json",
          );
          const index: unknown = JSON.parse(fs.readFileSync(deprecatedIndex, "utf8"));
          fs.writeFileSync(
            deprecatedIndex,
            JSON.stringify({
              ...(typeof index === "object" ? index : {}),
              deprecation: {
                deprecatedAt: "2026-01-01T00:00:00.000Z",
                reason: "obsolete",
                message: "No longer maintained.",
              },
            }),
          );
          registry.writeSkill("advancing", [
            ...accepted,
            { version: "1.1.0", body: "Advanced guidance." },
          ]);
          fs.rmSync(nodePath.join(workspace.root, ".claude/skills/drifted"), {
            recursive: true,
          });
          const steadyFiles = [".claude/skills/steady/SKILL.md", "CLAUDE.md", "AGENTS.md"].filter(
            (file) => workspace.exists(file),
          );
          const steadyBytes = steadyFiles.map((file) => workspace.readFile(file));

          const sources = yield* PlanSources;
          const acquired: Array<string> = [];
          yield* Effect.gen(function* () {
            const request = configuredUpdateRequest({});

            const before = workspace.snapshot();
            const previewed = yield* UpdateExtensions.prepare(request);
            if (previewed.outcome !== "planned") throw new Error(previewed.outcome);
            const preview = (yield* UpdateExtensions.previewOrApply(
              previewed,
              previewPlanExecution,
            )).operationResult;
            expect(workspace.snapshot()).toEqual(before);
            expect(deriveOperationOutcome(preview)).toBe("previewed");
            expect(preview.units.map((unit) => [unit.id, unit.proposal])).toEqual(
              expect.arrayContaining([
                ["skill:steady", "unchanged"],
                ["skill:deprecated", "unchanged"],
                ["rule:steady", "unchanged"],
                ["knowledge:steady", "unchanged"],
                ["skill:advancing", "updated"],
                ["skill:drifted", "unchanged"],
              ]),
            );
            // A current entry keeps its Registry lifecycle warning.
            const deprecated = previewed.execution.plan.jobs
              .flatMap((job) => job.steps)
              .find((step) => step.key === "skill:deprecated");
            expect(deprecated?.selectionOnly).toBeDefined();
            expect(
              deprecated?.readiness === "warn"
                ? deprecated.warnings.map(warningText).join("; ")
                : "",
            ).toContain("@acme/skills/deprecated is deprecated");
            // A current entry is planned with nothing to acquire and nothing to expose.
            for (const step of previewed.execution.plan.jobs.flatMap((job) => job.steps))
              if (STEADY.includes(step.key ?? ""))
                expect([step.key, acquisitionRefsForStep(step), step.exposureRefs ?? []]).toEqual([
                  step.key,
                  [],
                  [],
                ]);

            const candidate = yield* UpdateExtensions.prepare(request);
            if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
            const applied = (yield* UpdateExtensions.previewOrApply(
              candidate,
              preapprovedPlanExecution,
            )).operationResult;

            expect(deriveOperationOutcome(applied)).toBe("applied");
            expect(
              Object.fromEntries(applied.units.map((unit) => [unit.id, unit.state])),
            ).toMatchObject({
              "skill:steady": "unchanged",
              "skill:deprecated": "unchanged",
              "rule:steady": "unchanged",
              "knowledge:steady": "unchanged",
              "skill:advancing": "committed",
              "skill:drifted": "unchanged",
            });
            expect(acquired).toEqual(["advancing"]);
            expect(workspace.readFile("axm.lock")).toContain('version = "1.1.0"');
            expect(workspace.readFile(".claude/skills/advancing/SKILL.md")).toContain(
              "Advanced guidance.",
            );
            expect(workspace.exists(".claude/skills/drifted/SKILL.md")).toBe(false);
            expect(steadyFiles.map((file) => workspace.readFile(file))).toEqual(steadyBytes);
          }).pipe(
            Effect.provideService(PlanSources, {
              ...sources,
              acquire: (ref) =>
                Effect.suspend(() => {
                  acquired.push(extensionRefName(ref));
                  return sources.acquire(ref);
                }),
            }),
          );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  { timeout: 60_000 }, // Installs every settling type, advances and drifts some, then updates.
);

it.effect.each([
  { path: ".gitignore", text: "dist/\n# axm:instruction-aliases\n/CLAUDE.md\n" },
  { path: "CLAUDE.md", text: "Written by hand.\n" },
  { path: ".claude/settings.json", text: "{" },
])("leaves an unrelated install-time problem in $path for diagnostics", ({ path, text }) => {
  const { workspace, registry, cleanup } = makeInstallWorld({
    settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
  });
  const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];
  return workspace
    .provide(
      Effect.gen(function* () {
        fs.mkdirSync(nodePath.join(workspace.root, ".git"));
        for (const type of ["rule", "hook", "knowledge"] as const) {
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
        const target = nodePath.join(workspace.root, path);
        fs.rmSync(target, { force: true });
        fs.writeFileSync(target, text);
        const before = workspace.snapshot();

        const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
        if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
        const applied = (yield* UpdateExtensions.previewOrApply(
          candidate,
          preapprovedPlanExecution,
        )).operationResult;

        expect(deriveOperationOutcome(applied)).toBe("no-op");
        expect(applied.units).toHaveLength(3);
        for (const unit of applied.units) {
          expect(unit.state).toBe("unchanged");
          expect(unit.warnings ?? []).toEqual([]);
        }
        expect(workspace.snapshot()).toEqual(before);
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});

/** A skill named `review` served from an HTTP URL or a Git branch. */
const servedSkill = (kind: "HTTP" | "Git", requests: string[]) =>
  Effect.gen(function* () {
    if (kind === "Git") {
      const remote = yield* Effect.acquireRelease(
        makeGitSkillRepository({ name: "review" }),
        (remote) => Effect.sync(remote.cleanup),
      );
      return { source: remote.url, httpClient: undefined };
    }
    const artifact = "https://skills.example.test/review/SKILL.md";
    const body = new TextEncoder().encode("---\nname: review\n---\n# Accepted guidance.\n");
    const client = HttpClient.make((request) =>
      Effect.sync(() => {
        requests.push(request.url);
        return HttpClientResponse.fromWeb(
          request,
          request.url === artifact ? new Response(body) : new Response(null, { status: 404 }),
        );
      }),
    );
    return { source: artifact, httpClient: Layer.succeed(HttpClient.HttpClient, client) };
  });

it.effect.each(["HTTP", "Git"] as const)(
  "reports a current skill from a %s source without a second acquisition after comparison",
  (kind) =>
    Effect.gen(function* () {
      const requests: string[] = [];
      const { source, httpClient } = yield* servedSkill(kind, requests);
      const workspace = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeLifecycleFixture({
            sources: "live",
            settings: { agents: ["claude-code"] },
            ...(httpClient === undefined ? {} : { httpClient }),
          }),
        ),
        (workspace) => Effect.sync(() => workspace.cleanup()),
      );
      yield* workspace.provide(
        applyInstall(installRequest({ subject: { kind: "source", source } })),
      );
      const lockBefore = workspace.readFile("axm.lock");
      const projection = workspace.readFile(".claude/skills/review/SKILL.md");
      requests.length = 0;

      const acquired: Array<string> = [];
      const operationResult = expectResolved(
        yield* workspace.provide(
          Effect.gen(function* () {
            const sources = yield* PlanSources;
            return yield* applyUpdate(configuredUpdateRequest({})).pipe(
              Effect.provideService(PlanSources, {
                ...sources,
                acquire: (ref) =>
                  Effect.suspend(() => {
                    acquired.push(extensionRefName(ref));
                    return sources.acquire(ref);
                  }),
              }),
            );
          }),
        ),
      );

      expect(operationResult.units.map((unit) => [unit.id, unit.state])).toEqual([
        ["skill:review", "unchanged"],
      ]);
      expect(acquired).toEqual([]);
      expect(requests).toEqual(kind === "HTTP" ? [source] : []);
      expect(workspace.readFile("axm.lock")).toBe(lockBefore);
      expect(workspace.readFile(".claude/skills/review/SKILL.md")).toBe(projection);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "does not plan either component of an unchanged shared package for instruction drift",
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
      const { workspace } = world;
      const source = nodePath.join(workspace.root, "upstream");
      writeLocalSkillPackage(source, { name: "shared" });
      writeLocalRulePackage(source, { name: "shared" });
      for (const args of [
        ["init", "--initial-branch=main"],
        ["add", "."],
        [
          "-c",
          "user.name=Fixture",
          "-c",
          "user.email=fixture@example.test",
          "commit",
          "-m",
          "Shared",
        ],
      ])
        execFileSync("git", args, { cwd: source, stdio: "ignore" });
      const remote = yield* Effect.acquireRelease(
        Effect.promise(() => serveBareRepository({ root: workspace.root, source, name: "shared" })),
        (remote) => Effect.sync(remote.stop),
      );
      yield* workspace.provide(
        Effect.gen(function* () {
          fs.mkdirSync(nodePath.join(workspace.root, ".git"));
          for (const type of ["skill", "rule"] as const)
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type,
                subject: { kind: "source", source: remote.url },
                names: ["shared"],
                all: false,
              }),
            );
          // The Rule planner refuses while this region is malformed.
          fs.writeFileSync(
            nodePath.join(workspace.root, ".gitignore"),
            "dist/\n# axm:instruction-aliases\n/CLAUDE.md\n",
          );

          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          const steps = candidate.execution.plan.jobs.flatMap((job) => job.steps);
          const preview = (yield* UpdateExtensions.previewOrApply(candidate, previewPlanExecution))
            .operationResult;

          expect(steps.map((step) => step.selectionOnly)).toEqual([true, true]);
          expect(preview.units.map((unit) => unit.label)).toEqual([
            "skills/shared",
            "rules/shared",
          ]);
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  120_000,
);

it.effect("reports a current skill a Pack supplies as already current without acquiring it", () => {
  const { workspace, registry, cleanup } = makeInstallWorld();
  registry.writeSkill("review", [{ version: "1.0.0", body: "Accepted guidance." }]);
  registry.writePack("toolkit", [
    { version: "1.0.0", dependencies: { "@acme/skills/review": "^1.0.0" } },
  ]);
  return workspace
    .provide(
      Effect.gen(function* () {
        yield* applyInstallAcceptingExecutionChanges(
          installRequest({
            type: "pack",
            subject: { kind: "source", source: "@acme/packs/toolkit" },
          }),
        );
        const lockBefore = workspace.readFile("axm.lock");
        const sources = yield* PlanSources;
        const acquired: Array<string> = [];
        // A skill sweep leaves the Pack out, so its member is planned on its own.
        const { candidate, applied } = yield* Effect.gen(function* () {
          const candidate = yield* UpdateExtensions.prepare(
            configuredUpdateRequest({ type: "skill" }),
          );
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          const { operationResult } = yield* UpdateExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          );
          return { candidate, applied: operationResult };
        }).pipe(
          Effect.provideService(PlanSources, {
            ...sources,
            acquire: (ref) =>
              Effect.suspend(() => {
                acquired.push(extensionRefName(ref));
                return sources.acquire(ref);
              }),
          }),
        );

        expect(
          candidate.execution.plan.jobs
            .flatMap((job) => job.steps)
            .map((step) => [step.key, step.selectionOnly !== undefined]),
        ).toEqual([["skill:review", true]]);
        expect(applied.units.map((unit) => [unit.id, unit.state])).toEqual([
          ["skill:review", "unchanged"],
        ]);
        expect(acquired).toEqual([]);
        expect(workspace.readFile("axm.lock")).toBe(lockBefore);
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});

it.effect.each([
  { type: "rule", label: "Rule" },
  { type: "knowledge", label: "Knowledge bundle" },
] as const)(
  "keeps unchanged $label supplied by a Pack independent from unrelated instruction drift",
  ({ type }) => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];
    registry.writeRule("member", accepted);
    registry.writeKnowledge("member", accepted);
    registry.writePack("toolkit", [
      {
        version: "1.0.0",
        dependencies: { "@acme/rules/member": "^1.0.0", "@acme/knowledge/member": "^1.0.0" },
      },
    ]);
    return workspace
      .provide(
        Effect.gen(function* () {
          fs.mkdirSync(nodePath.join(workspace.root, ".git"));
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: "@acme/packs/toolkit" },
            }),
          );
          // An opening fence without its closing fence.
          fs.writeFileSync(
            nodePath.join(workspace.root, ".gitignore"),
            "dist/\n# axm:instruction-aliases\n/CLAUDE.md\n",
          );

          // A typed sweep leaves the Pack out, so its member is planned on its own.
          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({ type }));
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          const applied = (yield* UpdateExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          )).operationResult;

          expect(applied.units.map((unit) => [unit.id, unit.state])).toEqual([
            [`${type}:member`, "unchanged"],
          ]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
);

it.effect("keeps the warning that holds a current skill below its newest release", () => {
  const { workspace, registry, cleanup } = makeInstallWorld();
  const accepted = { version: "1.0.0", body: "Accepted guidance." };
  registry.writeSkill("review", [accepted]);
  registry.writePack("toolkit", [
    { version: "1.0.0", dependencies: { "@acme/skills/review": "~1.0.0" } },
  ]);
  return workspace
    .provide(
      Effect.gen(function* () {
        for (const type of ["skill", "pack"] as const)
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type,
              subject: {
                kind: "source",
                source: `@acme/${toExtensionTypePlural(type)}/${type === "skill" ? "review" : "toolkit"}`,
              },
            }),
          );
        registry.writeSkill("review", [accepted, { version: "1.1.0", body: "Advanced." }]);
        const held =
          '@acme/skills/review held at 1.0.0 by pack "@acme/packs/toolkit" (~1.0.0), latest is 1.1.0';

        // A skill sweep leaves the Pack out, so the skill is planned on its own.
        const candidate = yield* UpdateExtensions.prepare(
          configuredUpdateRequest({ type: "skill" }),
        );
        if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
        const steps = candidate.execution.plan.jobs.flatMap((job) => job.steps);
        const applied = (yield* UpdateExtensions.previewOrApply(
          candidate,
          preapprovedPlanExecution,
        )).operationResult;

        expect(
          steps.map((step) => [
            step.key,
            step.selectionOnly !== undefined,
            step.readiness === "ready" ? step.message : undefined,
          ]),
        ).toEqual([["skill:review", true, `Resolution unchanged; ${held}`]]);
        expect(applied.units.map((unit) => [unit.id, unit.state, unit.warnings ?? []])).toEqual([
          ["skill:review", "unchanged", [held]],
        ]);
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});

it.effect("compares local source bytes and refuses a source changed after selection", () => {
  const { workspace, cleanup } = makeInstallWorld();
  const source = writeLocalSkillPackage(workspace.root, { name: "mutable" });
  return workspace
    .provide(
      Effect.gen(function* () {
        yield* applyInstall(installRequest({ subject: { kind: "source", source } }));
        const request = configuredUpdateRequest({ type: "skill" });
        const initial = yield* UpdateExtensions.prepare(request);
        if (initial.outcome !== "planned") throw new Error(initial.outcome);
        expect(
          initial.execution.plan.jobs.flatMap((job) => job.steps.map((step) => step.selectionOnly)),
        ).toEqual([true]);
        fs.appendFileSync(nodePath.join(source, "src/SKILL.md"), "\nNew guidance.\n");
        const changed = workspace.snapshot();
        const stale = yield* UpdateExtensions.previewOrApply(initial, preapprovedPlanExecution);
        expect(stale.operationResult.blocking?.class).toBe("stale-candidate");
        expect(workspace.snapshot()).toEqual(changed);
        const advance = expectResolved(yield* applyUpdate(request));
        expect(advance.units.map((unit) => [unit.id, unit.state])).toEqual([
          ["skill:mutable", "committed"],
        ]);
        expect(workspace.readFile(".claude/skills/mutable/SKILL.md")).toContain("New guidance.");
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});

it.effect(
  "preview and apply preserve an edited advancing package and allow independent work",
  () => {
    const { workspace, registry, cleanup } = makeInstallWorld();
    return workspace
      .provide(
        Effect.gen(function* () {
          const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];
          for (const name of ["changed", "other"]) {
            registry.writeSkill(name, accepted);
            yield* applyInstall(
              installRequest({ subject: { kind: "source", source: `@acme/skills/${name}` } }),
            );
            registry.writeSkill(name, [
              ...accepted,
              { version: "1.1.0", body: "Advanced guidance." },
            ]);
          }
          const root = fileRegistryPackagePath(registry, "skills", "changed");
          workspace.writeFile(`${root}/notes.txt`, "User data.\n");
          const before = workspace.snapshot();
          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          const preview = (yield* UpdateExtensions.previewOrApply(candidate, previewPlanExecution))
            .operationResult;
          expect(preview.units.map((unit) => [unit.id, unit.state])).toEqual([
            ["skill:changed", "blocked"],
            ["skill:other", "ready"],
          ]);
          expect(preview.units[0]?.blocking?.detail).toContain(root);
          expect(workspace.snapshot()).toEqual(before);
          const applied = expectResolved(yield* applyUpdate(configuredUpdateRequest({})));
          expect(deriveOperationOutcome(applied)).toBe("partial");
          expect(applied.units.map((unit) => [unit.id, unit.state])).toEqual([
            ["skill:changed", "blocked"],
            ["skill:other", "committed"],
          ]);
          expect(workspace.readFile(`${root}/notes.txt`)).toBe("User data.\n");
          expect(workspace.readFile(`${root}/src/SKILL.md`)).toContain("Accepted guidance.");
          expect(workspace.readFile(".claude/skills/other/SKILL.md")).toContain(
            "Advanced guidance.",
          );
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
);
