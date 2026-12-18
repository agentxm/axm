import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as Layer from "effect/Layer";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach, expectTypeOf } from "vitest";

import { deriveOperationOutcome, previewPlanExecution } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { InstallExtensions } from "../index.js";
import { applyActivation } from "../activation/test-helpers.js";
import { defineSpecification } from "@agentxm/specification-metadata";

import {
  writeLocalRulePackage,
  writeLocalSkillPackage,
  writeLocalSubagentPackage,
} from "../../testing/local-packages.js";
import {
  applyInstall,
  installRequest,
  makeInstallWorld,
  previewInstall,
} from "../../testing/install-world.js";

export const specification = defineSpecification({
  requirement: "cli/install/apply-realizes-the-previewed-closure",
  title: "An unchanged install request applies the plan shown in its preview",
  statement:
    "When an install preview is followed by an apply of the same request against an unchanged workspace, the install shall realize exactly the closure the preview described, committing the same plan candidate and the same units, and the described extension shall be present in the workspace afterwards; if material workspace state changes after preparation, apply shall reject the stale candidate without overwriting the intervening change, including warm no-op installs.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "extension-adoption"],
  boundaryRationale:
    "Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["cli/install/preview-is-pure"],
  supersedes: [],
  assumptions: [],
  openQuestions: [
    "The install preview lists the closure's units and plan candidate but no artifact paths or target surfaces, while the apply lists both; whether a preview should describe target surfaces, as skill and subagent creation do, is unresolved, so this specification requires agreement on the plan candidate and unit set only.",
  ],
});

describe("Install apply realizes the previewed closure", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("distinguishes explicit Antigravity user projection from project-only setup", () => {
    const { workspace, cleanup } = makeInstallWorld({
      scope: "user",
      settings: { agents: ["antigravity", "antigravity-cli"] },
    });
    cleanups.push(cleanup);
    const source = writeLocalSubagentPackage(workspace.root, { name: "code-review" });
    const request = installRequest({ type: "subagent", subject: { kind: "source", source } });
    return workspace
      .provide(
        Effect.gen(function* () {
          const path = yield* Path.Path;
          const fs = yield* FileSystem.FileSystem;
          const directory = path.join(workspace.home, ".gemini/config/agents");
          for (const run of [previewInstall, applyInstall]) {
            const result = yield* run(request);
            const unit = result.units[0];
            const outcomes = unit?.agentOutputStatuses ?? unit?.artifact?.agentOutputStatuses ?? [];
            for (const agentId of ["antigravity", "antigravity-cli"])
              expect(outcomes).toContainEqual(
                expect.objectContaining({
                  agentId,
                  reason: expect.stringContaining(
                    "workspace setup manages only project-scope subagents",
                  ),
                  path: directory,
                }),
              );
            expect(yield* fs.exists(path.join(directory, "code-review.md"))).toBe(
              run === applyInstall,
            );
          }
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("refuses an unowned shared Skill in Antigravity preview and application", () => {
    const { workspace, cleanup } = makeInstallWorld({
      settings: { agents: ["antigravity", "antigravity-cli"] },
    });
    cleanups.push(cleanup);
    const source = writeLocalSkillPackage(workspace.root, { name: "code-review" });
    workspace.writeFile(".agents/skills/code-review/SKILL.md", "Local instructions.\n");
    const before = workspace.snapshot();
    const request = installRequest({ type: "skill", subject: { kind: "source", source } });
    return workspace
      .provide(
        Effect.gen(function* () {
          for (const run of [previewInstall, applyInstall]) {
            const result = yield* run(request);
            expect(deriveOperationOutcome(result)).toBe("blocked");
            expect(result.units[0]?.message).toContain("Preserved unowned skill artifact");
            expect(workspace.snapshot()).toEqual(before);
          }
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect.each(["directory", "symlink"] as const)(
    "bundled recovery reports an existing unowned %s in both preview and apply",
    (kind) => {
      const { workspace, cleanup } = makeInstallWorld({
        settings: { skills: { axm: { source: "workspace", origin: "bundled" } } },
      });
      cleanups.push(cleanup);
      return workspace
        .provide(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem;
            const path = yield* Path.Path;
            const target = path.join(workspace.root, ".claude/skills/axm");
            if (kind === "directory") {
              workspace.writeFile(".claude/skills/axm/SKILL.md", "Preserve these instructions.\n");
            } else {
              workspace.writeFile("older-skill/SKILL.md", "Preserve this source.\n");
              yield* fs.makeDirectory(path.dirname(target), { recursive: true });
              yield* fs.symlink(path.join(workspace.root, "older-skill"), target);
            }
            const before = workspace.snapshot();
            const request = installRequest({ type: "skill", subject: { kind: "bundled" } });
            const preview = yield* previewInstall(request);
            expect(deriveOperationOutcome(preview)).toBe("blocked");
            expect(JSON.stringify(preview)).toContain("Preserved unowned skill artifact");
            expect(JSON.stringify(preview)).toContain(target);
            expect(workspace.snapshot()).toEqual(before);
            const applied = yield* applyInstall(request);
            expect(deriveOperationOutcome(applied)).toBe("blocked");
            expect(applied.candidateId).toBe(preview.candidateId);
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("instruction setup follows active Pack members in preview and apply", () => {
    const { workspace, registry, cleanup } = makeInstallWorld();
    cleanups.push(cleanup);
    registry.writeKnowledge("handbook", [{ version: "1.0.0", body: "Team handbook." }]);
    registry.writeSkill("review", [{ version: "1.0.0", body: "Review changes." }]);
    const skills = { "@acme/skills/review": "^1.0.0" };
    const kit = {
      version: "1.0.0",
      dependencies: { ...skills, "@acme/knowledge/handbook": "^1.0.0" },
    };
    registry.writePack("kit", [kit]);
    const prepare = (source: string) =>
      InstallExtensions.prepare(installRequest({ subject: { kind: "source", source } }));
    return workspace
      .provide(
        Effect.gen(function* () {
          const first = yield* prepare("@acme/packs/kit");
          const preview = yield* InstallExtensions.previewOrApply(first, previewPlanExecution);
          expect(preview.instructionFilesPending).toBe(true);
          const installed = yield* InstallExtensions.previewOrApply(
            first,
            preapprovedPlanExecution,
          );
          expect(deriveOperationOutcome(installed.operationResult)).toBe("applied");
          expect(installed.instructionFilesPending).toBe(true);
          const pending = (source: string) =>
            prepare(source).pipe(
              Effect.flatMap((candidate) =>
                InstallExtensions.previewOrApply(candidate, previewPlanExecution),
              ),
              Effect.map((result) => result.instructionFilesPending),
            );
          expect(yield* pending("@acme/packs/kit")).toBe(true);
          registry.writePack("kit", [kit, { version: "1.1.0", dependencies: skills }]);
          expect(yield* pending("@acme/packs/kit@1.1.0")).toBe(false);
          yield* applyActivation({ type: "knowledge", name: "handbook", enabled: false });
          expect(yield* pending("@acme/packs/kit@1.0.0")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "an install preview reads instruction status only on demand and shares it across consumers",
    () => {
      const { workspace, cleanup } = makeInstallWorld();
      cleanups.push(cleanup);
      const source = writeLocalRulePackage(workspace.root, { name: "writing-style" });
      return workspace
        .provide(
          Effect.gen(function* () {
            const candidate = yield* InstallExtensions.prepare(
              installRequest({ type: "rule", subject: { kind: "source", source } }),
            );
            const path = yield* Path.Path;
            const settings = path.join(workspace.root, "axm.json");
            const recorder = yield* FileSystemRecorder;
            const initial = workspace.snapshot();
            const before = recorder.contentReads(settings);
            const simple = yield* InstallExtensions.previewOrApply(
              candidate,
              previewPlanExecution,
              { instructionStatus: false },
            );
            expectTypeOf(simple).not.toHaveProperty("instructionFilesPending");
            expect(simple).not.toHaveProperty("instructionFilesPending");
            expect(deriveOperationOutcome(simple.operationResult)).toBe("previewed");
            expect(recorder.contentReads(settings)).toBe(before);
            const detailed = InstallExtensions.previewOrApply(candidate, previewPlanExecution);
            const both = yield* workspaceQuery(
              Effect.all([detailed, detailed], { concurrency: 2 }),
            );
            expect(both.map((result) => result.instructionFilesPending)).toEqual([true, true]);
            expect(both.map((result) => result.operationResult.candidateId)).toEqual([
              simple.operationResult.candidateId,
              simple.operationResult.candidateId,
            ]);
            expect(recorder.contentReads(settings)).toBe(before + 1);
            expect(workspace.snapshot()).toEqual(initial);
            workspace.writeFile("axm.json", JSON.stringify({ instructionFiles: false }));
            const changed = yield* detailed;
            expectTypeOf(changed.instructionFilesPending).toEqualTypeOf<boolean>();
            expect(changed.instructionFilesPending).toBe(false);
            expect(recorder.contentReads(settings)).toBe(before + 2);
          }),
        )
        .pipe(
          Effect.provide(
            Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeFileSystem.layer)),
          ),
        );
    },
  );

  it.effect.each(["skill", "subagent"] as const)(
    "reports creation, reuse and repair of the selected local %s",
    (type) => {
      const { workspace, cleanup } = makeInstallWorld({
        settings: { agents: ["antigravity", "antigravity-cli"] },
      });
      cleanups.push(cleanup);
      const write = type === "skill" ? writeLocalSkillPackage : writeLocalSubagentPackage;
      const source = write(workspace.root, { name: "code-review" });
      const request = installRequest({ type, subject: { kind: "source", source } });
      return workspace
        .provide(
          Effect.gen(function* () {
            for (const change of ["created", "unchanged", "updated"] as const) {
              if (change === "updated") {
                const path = yield* Path.Path;
                const fs = yield* FileSystem.FileSystem;
                const target = type === "skill" ? "skills/code-review" : "agents/code-review.md";
                yield* fs.remove(path.join(workspace.root, ".agents", target), { recursive: true });
              }
              const before = workspace.snapshot();
              const preview = yield* previewInstall(request);
              expect(preview.units[0]?.artifact?.change).toBe(change);
              expect(workspace.snapshot()).toEqual(before);
              const apply = yield* applyInstall(request);
              expect(apply.units[0]?.artifact?.change).toBe(change);
              if (change === "unchanged") expect(workspace.snapshot()).toEqual(before);
            }
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("rejects a stale warm explicit install", () => {
    const { workspace, cleanup } = makeInstallWorld();
    cleanups.push(cleanup);
    const source = writeLocalSkillPackage(workspace.root, { name: "code-review" });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstall(
            installRequest({ type: "skill", subject: { kind: "source", source } }),
          );
          const candidate = yield* InstallExtensions.prepare(
            installRequest({
              subject: { kind: "source", source },
            }),
          );
          const beforePreview = workspace.snapshot();
          yield* InstallExtensions.previewOrApply(candidate, previewPlanExecution);
          expect(workspace.snapshot()).toEqual(beforePreview);
          workspace.writeFile(
            "agent_extensions/_local/project/vendor/code-review/src/SKILL.md",
            "Intervening edit.\n",
          );
          const intervening = workspace.snapshot();
          const { operationResult: result } = yield* InstallExtensions.previewOrApply(
            candidate,
            preapprovedPlanExecution,
          );
          expect(result.blocking?.class, JSON.stringify(result)).toBe("stale-candidate");
          expect(workspace.snapshot()).toEqual(intervening);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("apply commits the same plan candidate and units the preview described", () => {
    const { workspace, cleanup } = makeInstallWorld();
    cleanups.push(cleanup);
    const source = writeLocalSkillPackage(workspace.root, { name: "code-review" });
    const request = installRequest({ type: "skill", subject: { kind: "source", source } });
    return workspace
      .provide(
        Effect.gen(function* () {
          const previewed = yield* previewInstall(request);
          const applied = yield* applyInstall(request);

          expect(deriveOperationOutcome(previewed)).toBe("previewed");
          expect(deriveOperationOutcome(applied)).toBe("applied");
          expect(previewed.candidateId).toEqual(expect.any(String));
          expect(applied.candidateId).toBe(previewed.candidateId);

          const describedUnits = previewed.units.map((unit) => unit.id);
          expect(describedUnits.length).toBeGreaterThan(0);
          expect(applied.units.map((unit) => unit.id)).toEqual(describedUnits);
          expect(applied.units.every((unit) => unit.state === "committed")).toBe(true);

          expect(workspace.exists(".claude/skills/code-review")).toBe(true);
          expect(workspace.exists("agent_extensions/_local/project/vendor/code-review")).toBe(true);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
