import { vi } from "vitest";
import { verifyWorkspaceRead, workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { defineSpecification } from "@agentxm/specification-metadata";
import { RenderSubagent, SubagentRenderResultSchema } from "../index.js";
import { makeInspectionFixture } from "../testing.js";

export const specification = defineSpecification({
  requirement: "cli/subagents/show/renders-selected-runtime-without-mutation",
  title: "Subagent render inspection compiles one runtime without writing state",
  statement:
    "When subagents show selects --render for a catalog runtime, AXM shall compile the package's selected implementation for that runtime and scope, even if the runtime is not configured, reporting its mode, native identity, source dependencies, output paths and complete output content. Unsupported placement or implementation shall be reported explicitly. Render inspection shall not change package content, configuration, lock state, receipts or native files.",
  class: "functional",
  role: "interface",
  goals: [
    "agent-interoperability",
    "actionable-diagnostics",
    "machine-automation",
    "safe-repetition",
  ],
  methods: ["example", "decision-table"],
  boundary: "platform",
  boundaryRationale:
    "The query runs with real canonical files and workspace services; complete before/after snapshots observe read-only behavior without process or network effects.",
  derivedFrom: ["cli/type-shows-report-source-and-version"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Subagent render inspection", () => {
  it.effect(
    "two runtime render decisions share one contained package and fresh inspection renders an edited portable source",
    () => {
      const file = "subagents/reviewer/subagent.json";
      const manifest = JSON.stringify({
        owner: "@acme",
        type: "subagent",
        name: "reviewer",
        version: "1.0.0",
        description: "Review",
        core: { instructions: "core.md" },
        implementations: { cursor: { kind: "native", source: "cursor.md" } },
      });
      const fixture = makeInspectionFixture({
        settings: {
          owner: "@acme",
          agents: [],
          subagents: { reviewer: { source: "workspace", enabled: false } },
        },
        files: {
          [file]: manifest,
          "subagents/reviewer/core.md": "Original portable bytes.",
          "subagents/reviewer/cursor.md":
            "---\nname: cursor-review\ndescription: Review\n---\nNative cursor bytes.",
        },
      });
      return fixture
        .provide(
          workspaceQuery(
            Effect.gen(function* () {
              const parse = yield* Effect.acquireRelease(
                Effect.sync(() => vi.spyOn(JSON, "parse")),
                (spy) => Effect.sync(() => spy.mockRestore()),
              );
              const count = (text = manifest) =>
                parse.mock.calls.filter(([source]) => source === text).length;
              const portable = () =>
                RenderSubagent.query({ name: "reviewer", agentId: "claude-code" });
              const left = yield* portable();
              expect(left.artifacts[0]?.content).toContain("Original portable bytes.");
              const first = count();
              const right = yield* RenderSubagent.query({ name: "reviewer", agentId: "cursor" });
              expect(right.artifacts[0]?.content).toContain("Native cursor bytes.");
              expect([first, count()]).toEqual([1, 1]);
              fixture.writeFile("subagents/reviewer/core.md", "Edited portable bytes.");
              const fresh = yield* verifyWorkspaceRead(portable());
              expect(fresh.artifacts[0]?.content).toContain("Edited portable bytes.");
              expect(count()).toBe(1);
              const redirected = manifest.replace('"core.md"', '"replacement.md"');
              fixture.writeFile(file, redirected);
              fixture.writeFile(
                "subagents/reviewer/replacement.md",
                "Selected by the changed manifest.",
              );
              const changed = yield* verifyWorkspaceRead(portable());
              expect(changed.artifacts[0]?.content).toContain("Selected by the changed manifest.");
              expect([count(), count(redirected)]).toEqual([1, 1]);
            }),
          ),
        )
        .pipe(
          Effect.scoped,
          Effect.provide(NativePlatformTest),
          Effect.ensuring(Effect.sync(fixture.cleanup)),
        );
    },
  );

  for (const agentId of ["codex", "opencode"] as const)
    it.effect(`binds ${agentId} package resources without writing the inspected package`, () => {
      const source = agentId === "codex" ? "native/review.toml" : "native/review.md";
      const fixture = makeInspectionFixture({
        settings: {
          owner: "@acme",
          agents: [],
          subagents: { reviewer: { source: "workspace", enabled: false } },
        },
        files: {
          "subagents/reviewer/subagent.json": JSON.stringify({
            owner: "@acme",
            type: "subagent",
            name: "reviewer",
            version: "1.0.0",
            description: "Review",
            core: { instructions: "core.md" },
            implementations: { [agentId]: { kind: "native", source } },
          }),
          "subagents/reviewer/core.md": "Unused portable instructions.",
          "subagents/reviewer/prompts/review.md": "Read the project conventions.",
          [`subagents/reviewer/${source}`]:
            agentId === "codex"
              ? 'name = "reviewer"\ndescription = "Review"\ndeveloper_instructions = "Review."\nmodel_instructions_file = "../prompts/review.md"\n'
              : '---\ndescription: Review\nprompt: "{file:../prompts/review.md}"\n---\n',
        },
      });
      const before = fixture.snapshot();
      return fixture
        .provide(
          Effect.gen(function* () {
            const result = yield* RenderSubagent.query({ name: "reviewer", agentId });
            expect(result.status).toBe("rendered");
            if (result.status !== "rendered") return;
            expect(result.sourceDependencies).toContain("prompts/review.md");
            const content = result.artifacts[0]?.content;
            if (agentId === "codex") {
              expect(content).toContain("/subagents/reviewer/prompts/review.md");
              expect(content).not.toContain('"../prompts/review.md"');
            } else {
              expect(content).toContain("---\nRead the project conventions.");
              expect(content).not.toContain("{file:");
            }
            expect(fixture.snapshot()).toEqual(before);
            expect(fixture.requests).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });

  for (const agentId of ["claude-code", "cursor", "windsurf", "chatgpt"] as const)
    it.effect(`renders or explicitly refuses unconfigured ${agentId}`, () => {
      const fixture = makeInspectionFixture({
        settings: {
          owner: "@acme",
          agents: [],
          subagents: { reviewer: { source: "workspace", enabled: false } },
        },
        files: {
          "subagents/reviewer/subagent.json": JSON.stringify({
            owner: "@acme",
            type: "subagent",
            name: "reviewer",
            version: "1.0.0",
            description: "Portable review",
            core: { instructions: "core.md" },
            implementations: { cursor: { kind: "native", source: "cursor.md" } },
          }),
          "subagents/reviewer/core.md": "Portable instructions.\n",
          "subagents/reviewer/cursor.md":
            "---\nname: native-reviewer\ndescription: Native review\n---\n\nDifferent native instructions.\n",
        },
      });
      const before = fixture.snapshot();
      return fixture
        .provide(
          Effect.gen(function* () {
            const result = yield* RenderSubagent.query({ name: "reviewer", agentId });
            expect(Schema.is(SubagentRenderResultSchema)(result)).toBe(true);
            expect(result.agentId).toBe(agentId);
            expect(result).toMatchObject({
              type: "subagent",
              version: "1.0.0",
              enabled: false,
              source: "workspace",
            });
            expect(result.fqn).toBe("@acme/subagents/reviewer");
            if (agentId === "windsurf" || agentId === "chatgpt") {
              expect(result.status).toBe("unsupported");
              if (result.status !== "unsupported") return;
              expect(result.reasonCode).toBeTruthy();
              expect(result.artifacts).toEqual([]);
            } else {
              expect(result.status).toBe("rendered");
              if (result.status !== "rendered") return;
              expect(result.mode).toBe(agentId === "cursor" ? "native" : "portable");
              expect(result.nativeName).toBe(agentId === "cursor" ? "native-reviewer" : "reviewer");
              expect(result.sourceDependencies).toContain(
                agentId === "cursor" ? "cursor.md" : "core.md",
              );
              expect(result.artifacts).toHaveLength(1);
              expect(result.artifacts[0]?.content).toContain(
                agentId === "cursor" ? "Different native instructions." : "Portable instructions.",
              );
              // Show reports the bytes the projection writes: a native render is
              // the native source verbatim, and no render carries AXM text.
              expect(result.artifacts[0]?.content).toBe(
                agentId === "cursor"
                  ? "---\nname: native-reviewer\ndescription: Native review\n---\n\nDifferent native instructions.\n"
                  : "---\nname: reviewer\ndescription: Portable review\n---\nPortable instructions.\n",
              );
              expect(result.artifacts[0]?.content).not.toMatch(/axm/i);
              expect(result.artifacts[0]?.path).toBe(
                agentId === "cursor"
                  ? ".cursor/agents/native-reviewer.md"
                  : ".claude/agents/reviewer.md",
              );
            }
            expect(fixture.snapshot()).toEqual(before);
            expect(fixture.requests).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});
