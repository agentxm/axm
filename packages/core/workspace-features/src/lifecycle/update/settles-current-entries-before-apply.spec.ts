import { warningText } from "@agentxm/workspace-kernel/operations";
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
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { PlanSources } from "@agentxm/workspace-kernel/planning";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { previewPlanExecution } from "@agentxm/workspace-kernel/operations";

import {
  applyInstall,
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { makeGitSkillRepository, serveBareRepository } from "../../testing/git-repositories.js";
import { writeLocalRulePackage, writeLocalSkillPackage } from "../../testing/local-packages.js";
import { makeLifecycleFixture } from "../testing.js";
import { applyUpdate, configuredUpdateRequest, expectResolved } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

export const specification = defineSpecification({
  requirement: "cli/update/settles-current-entries-before-apply",
  title: "Update reports current entries as already current without planning work for them",
  statement:
    "When a configured update resolves a selected entry from a Registry, Git or HTTP source to its accepted resolution and that entry's canonical content and native output are current, it shall report the entry as already current without acquiring, exposing or writing anything for it, a preview shall show it as already current, with any warning it carries, rather than as a planned change, and entries that advance or have drifted shall be applied in the same operation. An entry whose install planning refuses it or warns about it although its content is current, such as a Rule or Knowledge bundle while a managed region of .gitignore is malformed, shall be reported with that refusal or warning, as it is when the entry is planned. Components of one retained package shall be reported already current together or planned together.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundary: "platform",
  boundaryRationale:
    "Production lifecycle, acquisition and settlement services read and mutate a native temporary workspace installed from a file Registry, a locally served Git repository and an in-memory HTTP client; accepted rows, canonical packages and native projections are observed on disk.",
  methods: ["example"],
  derivedFrom: [
    "cli/update/advances-resolution-within-intent",
    "workspace/reconciliation/settled-installs-agree-with-install-preflight",
  ],
  supersedes: [],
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
  "reports current entries as already current while advancing and drifted entries are applied",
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
            )).resolution;
            expect(workspace.snapshot()).toEqual(before);
            expect(deriveOperationOutcome(preview)).toBe("previewed");
            expect(
              preview.units.map((unit) => [unit.id, unit.artifact?.change === "unchanged"]),
            ).toEqual(
              expect.arrayContaining([
                ["skill:steady", true],
                ["skill:deprecated", true],
                ["rule:steady", true],
                ["knowledge:steady", true],
                ["skill:advancing", false],
                ["skill:drifted", false],
              ]),
            );
            // A current entry keeps its Registry lifecycle warning.
            const deprecated = previewed.execution.plan.jobs
              .flatMap((job) => job.steps)
              .find((step) => step.key === "skill:deprecated");
            expect(deprecated?.settled).toBeDefined();
            expect(
              deprecated?.readiness === "warn"
                ? deprecated.warnings.map(warningText).join("; ")
                : "",
            ).toContain("@acme/skills/deprecated is deprecated");
            // A current entry is planned with nothing to acquire and nothing to expose.
            for (const step of previewed.execution.plan.jobs.flatMap((job) => job.steps))
              if (STEADY.includes(step.key ?? ""))
                expect([step.key, step.acquisitionRefs ?? [], step.exposureRefs ?? []]).toEqual([
                  step.key,
                  [],
                  [],
                ]);

            const candidate = yield* UpdateExtensions.prepare(request);
            if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
            const applied = (yield* UpdateExtensions.previewOrApply(
              candidate,
              preapprovedPlanExecution,
            )).resolution;

            expect(deriveOperationOutcome(applied)).toBe("applied");
            expect(
              Object.fromEntries(applied.units.map((unit) => [unit.id, unit.state])),
            ).toMatchObject({
              "skill:steady": "unchanged",
              "skill:deprecated": "unchanged",
              "rule:steady": "unchanged",
              "knowledge:steady": "unchanged",
              "skill:advancing": "committed",
              "skill:drifted": "committed",
            });
            expect(acquired).toEqual(["advancing"]);
            expect(workspace.readFile("axm.lock")).toContain('version = "1.1.0"');
            expect(workspace.readFile(".claude/skills/advancing/SKILL.md")).toContain(
              "Advanced guidance.",
            );
            expect(workspace.exists(".claude/skills/drifted/SKILL.md")).toBe(true);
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

/** Set the configured agents. */
const configureAgents = (root: string, agents: ReadonlyArray<string>) => {
  const file = nodePath.join(root, "axm.json");
  const settings: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(
    file,
    JSON.stringify({ ...(typeof settings === "object" ? settings : {}), agents }, null, 2),
  );
};

/**
 * Conditions in which an install planner refuses, or warns about, an entry
 * whose content is current, and what the update reports for that entry.
 */
const REFUSALS: ReadonlyArray<{
  readonly condition: string;
  readonly change: (root: string) => void;
  /** Unit id, state, and text its blocking detail, error or warnings contain. */
  readonly reported: ReadonlyArray<readonly [string, string, string]>;
}> = [
  {
    condition: "a managed region of .gitignore is malformed",
    change: (root) =>
      // An opening fence without its closing fence.
      fs.writeFileSync(
        nodePath.join(root, ".gitignore"),
        "dist/\n# axm:instruction-aliases\n/CLAUDE.md\n",
      ),
    reported: [
      ["rule:steady:planning-error", "blocked", "malformed AXM region fences"],
      ["knowledge:steady:planning-error", "blocked", "malformed AXM region fences"],
    ],
  },
  {
    condition: "an unrecorded file occupies an instruction route",
    change: (root) => {
      fs.rmSync(nodePath.join(root, "CLAUDE.md"));
      fs.writeFileSync(nodePath.join(root, "CLAUDE.md"), "Written by hand.\n");
    },
    reported: [
      ["rule:steady:planning-error", "blocked", "exists with different content"],
      ["knowledge:steady:planning-error", "blocked", "exists with different content"],
    ],
  },
  {
    condition: "no configured agent can take the subagent or the skill",
    change: (root) => configureAgents(root, ["codemaker"]),
    reported: [
      ["subagent:steady", "blocked", "No configured runtime can realize subagent steady"],
      ["skill:steady", "unchanged", "Skipping non-installable configured agents: codemaker"],
    ],
  },
  {
    condition: "an agent's hook settings cannot be read",
    change: (root) => fs.writeFileSync(nodePath.join(root, ".claude/settings.json"), "{"),
    reported: [
      [
        "hook:steady:planning-error",
        "failed",
        "Hook native locations cannot realize the proposed content",
      ],
    ],
  },
];

const PLANNED_TYPES = ["skill", "subagent", "rule", "hook", "knowledge"] as const;

it.effect.each(REFUSALS)(
  "reports what install planning reports for a current entry when $condition",
  ({ change, reported }) => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];
    return workspace
      .provide(
        Effect.gen(function* () {
          fs.mkdirSync(nodePath.join(workspace.root, ".git"));
          for (const type of PLANNED_TYPES) {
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
          change(workspace.root);

          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          const applied = (yield* UpdateExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          )).resolution;

          for (const [id, state, text] of reported) {
            const unit = applied.units.find((candidate) => candidate.id === id);
            expect([id, unit?.state]).toEqual([id, state]);
            expect(
              [
                unit?.blocking?.detail ?? "",
                unit?.error?.detail ?? "",
                ...(unit?.warnings?.map(warningText) ?? []),
              ].some((reportedText) => reportedText.includes(text)),
            ).toBe(true);
          }
          expect(deriveOperationOutcome(applied)).not.toBe("no-op");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
);

/** A skill named `review` served from an HTTP URL or a Git branch. */
const servedSkill = (kind: "HTTP" | "Git") =>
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
      Effect.sync(() =>
        HttpClientResponse.fromWeb(
          request,
          request.url === artifact ? new Response(body) : new Response(null, { status: 404 }),
        ),
      ),
    );
    return { source: artifact, httpClient: Layer.succeed(HttpClient.HttpClient, client) };
  });

it.effect.each(["HTTP", "Git"] as const)(
  "reports a current skill from a %s source as already current without acquiring it",
  (kind) =>
    Effect.gen(function* () {
      const { source, httpClient } = yield* servedSkill(kind);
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

      const acquired: Array<string> = [];
      const resolution = expectResolved(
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

      expect(resolution.units.map((unit) => [unit.id, unit.state])).toEqual([
        ["skill:review", "unchanged"],
      ]);
      expect(acquired).toEqual([]);
      expect(workspace.readFile("axm.lock")).toBe(lockBefore);
      expect(workspace.readFile(".claude/skills/review/SKILL.md")).toBe(projection);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

// Components of one retained package share one accepted snapshot, so one
// cannot advance while another stays current; a planner refusal of one is
// what plans a package whose other component was found current.
it.effect(
  "plans every component of a retained package when one of them is planned",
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
            .resolution;

          expect(steps.filter((step) => step.settled !== undefined)).toEqual([]);
          expect(preview.units.map((unit) => unit.label)).toEqual(["skills/shared, rules/shared"]);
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
          const { resolution } = yield* UpdateExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          );
          return { candidate, applied: resolution };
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
            .map((step) => [step.key, step.settled !== undefined]),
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
  "reports a current $label a Pack supplies with the instruction refusal when a managed region of .gitignore is malformed",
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
          )).resolution;

          expect(candidate.settled).toBeUndefined();
          expect(applied.units.map((unit) => [unit.id, unit.state])).toEqual([
            [`${type}:member`, "blocked"],
          ]);
          expect(applied.units[0]?.blocking?.detail).toContain("malformed AXM region fences");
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
        )).resolution;

        expect(
          steps.map((step) => [
            step.key,
            step.settled !== undefined,
            step.readiness === "ready" ? step.message : undefined,
          ]),
        ).toEqual([["skill:review", true, held]]);
        expect(applied.units.map((unit) => [unit.id, unit.state, unit.warnings ?? []])).toEqual([
          ["skill:review", "unchanged", [held]],
        ]);
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});
