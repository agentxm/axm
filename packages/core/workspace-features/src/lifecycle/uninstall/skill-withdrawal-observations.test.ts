import * as native from "node:fs";
import * as path from "node:path";
import { afterEach, expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Tracer from "effect/Tracer";
import { CurrentWorkObserver } from "@agentxm/host-primitives/work-observation";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { workspaceWithAuthoredExtension } from "../activation/test-helpers.js";
import { applyUninstall, uninstallRequest } from "./test-helpers.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

it.effect(
  "shares admitted Skill declaration and ownership with withdrawal, then reads the removed declaration for verification",
  () => {
    const workspace = workspaceWithAuthoredExtension({
      type: "skill",
      name: "review",
      enabled: true,
    });
    cleanups.push(workspace.cleanup);
    const root = workspace.root;
    const source = path.join(root, "skills/review/src");
    const projection = path.join(root, ".agents/skills/review");
    native.mkdirSync(path.dirname(projection), { recursive: true });
    native.symlinkSync(source, projection);
    const reads: Array<{
      readonly owners: ReadonlyArray<string>;
      readonly text: string;
      readonly phase: string | undefined;
    }> = [];
    let withdrawals = 0;
    const tracer = Tracer.make({
      span(options) {
        const span = new Tracer.NativeSpan(options);
        if (span.name === "SkillManager.prepareRemoval") withdrawals++;
        return span;
      },
    });
    const counted = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        return FileSystem.make({
          ...fs,
          readFile: (file) =>
            Effect.gen(function* () {
              const bytes = yield* fs.readFile(file);
              if (
                file === path.join(root, "axm.json") &&
                native.existsSync(path.join(root, ".axm/tmp/workspace-transition.lock/holder.json"))
              ) {
                const span = yield* Effect.option(Effect.currentSpan);
                const owners: Array<string> = [];
                let phase: string | undefined;
                for (
                  let at: Tracer.AnySpan | undefined = Option.getOrUndefined(span);
                  at?._tag === "Span";
                  at = Option.getOrUndefined(at.parent)
                ) {
                  owners.push(at.name);
                  if (at.name === "axm.observation.phase" && phase === undefined) phase = at.spanId;
                }
                if (owners.includes("Plan.applyPlan"))
                  reads.push({ owners, phase, text: new TextDecoder().decode(bytes) });
              }
              return bytes;
            }),
        });
      }),
    ).pipe(Layer.provideMerge(NodeServices.layer));
    return workspace
      .provide(
        Effect.gen(function* () {
          const result = yield* applyUninstall(
            uninstallRequest({ type: "skill", selector: "review" }),
          );
          expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
          expect(native.existsSync(projection)).toBe(false);
          expect(native.existsSync(path.join(source, "SKILL.md"))).toBe(true);
          expect(withdrawals).toBe(1);
          expect(
            reads.filter(({ owners }) => owners.includes("SkillManager.prepareRemoval")),
          ).toHaveLength(0);
          const declared = (text: string) => Object.hasOwn(JSON.parse(text).skills ?? {}, "review");
          const admitted = reads.find(
            ({ owners, text }) =>
              owners.includes("SkillManager.getConfiguredSource") && declared(text),
          );
          expect(admitted?.phase).toBeDefined();
          expect(reads.filter(({ phase }) => phase === admitted?.phase)).toHaveLength(1);
          expect(
            reads.some(
              ({ owners, text }) =>
                owners.includes("SkillManager.getConfiguredSource") && !declared(text),
            ),
          ).toBe(true);
        }).pipe(
          Effect.withTracer(tracer),
          Effect.withTracerEnabled(true),
          Effect.provideService(CurrentWorkObserver, {
            record: () => undefined,
            detailSelected: () => false,
          }),
        ),
      )
      .pipe(Effect.provide(counted));
  },
);
