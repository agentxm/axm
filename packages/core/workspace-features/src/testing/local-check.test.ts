import { lintSelectedSubjects } from "../linting/index.js";
import { SyncWorkspace } from "../sync/index.js";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { checkLocal, type LocalCheckRequest } from "../inspection/index.js";
import { makeAxmSkillCompatibilityPolicyLayer } from "@agentxm/cli-maintenance/official-skill/composition";
import { applySync, expectResolved, makeSyncFixture } from "./sync-fixture.js";

const owners = {
  lint: lintSelectedSubjects,
  convergence: SyncWorkspace.assessLocalMaterialization,
};

const checks: LocalCheckRequest["checks"] = ["compatibility", "ownership", "lint", "convergence"];

const inWorkspace = <A, E, R>(
  workspace: ReturnType<typeof makeSyncFixture>,
  effect: Effect.Effect<A, E, R>,
) =>
  workspace
    .provide(effect)
    .pipe(
      Effect.provide(
        Layer.merge(NodeServices.layer, makeAxmSkillCompatibilityPolicyLayer("1.0.0")),
      ),
      Effect.ensuring(Effect.sync(workspace.cleanup)),
    );

const convergenceOf = (document: {
  readonly assessments: ReadonlyArray<{ readonly kind: string; readonly conclusion: string }>;
}) => document.assessments.find(({ kind }) => kind === "convergence")?.conclusion;

it.effect("reports pending reconciliation without applying it, then passes", () => {
  const workspace = makeSyncFixture({
    settings: {
      owner: "@acme",
      agents: ["claude-code"],
      skills: { review: { source: "workspace" } },
    },
    files: {
      "skills/review/skill.json": JSON.stringify({
        type: "skill",
        owner: "@acme",
        name: "review",
        version: "1.0.0",
        description: "Review code",
      }),
      "skills/review/src/SKILL.md": "---\nname: review\ndescription: Review code\n---\n# Review\n",
    },
  });
  const request = {
    selection: { kind: "identities", identities: ["review"] },
    checks,
    strict: false,
    userHome: workspace.home,
  } satisfies LocalCheckRequest & { readonly userHome: string };
  return inWorkspace(
    workspace,
    Effect.gen(function* () {
      const before = workspace.snapshot();
      const pending = yield* checkLocal(request, owners);
      expect(pending.verdict.ok).toBe(false);
      expect(convergenceOf(pending)).toBe("attention-required");
      expect(workspace.snapshot()).toEqual(before);
      expect(deriveOperationOutcome(expectResolved(yield* applySync()))).toBe("applied");
      const synchronized = workspace.snapshot();
      const current = yield* checkLocal(request, owners);
      expect(current.verdict.ok).toBe(true);
      expect(current.reconciliation).toEqual([]);
      expect(workspace.snapshot()).toEqual(synchronized);
    }),
  );
});

it.effect("an unfiltered check reports a region left by undeclared rules", () => {
  const rule = (name: string) => ({
    [`rules/${name}/rule.json`]: JSON.stringify({
      type: "rule",
      name,
      owner: "@acme",
      version: "1.0.0",
      title: name,
      description: `The ${name} rule`,
    }),
    [`rules/${name}/src/RULE.md`]: `Follow the ${name} rule.\n`,
  });
  const skills = { review: { source: "workspace" } };
  const workspace = makeSyncFixture({
    settings: {
      owner: "@acme",
      agents: ["claude-code"],
      rules: { review: { source: "workspace" }, style: { source: "workspace" } },
      skills,
    },
    files: {
      ...rule("review"),
      ...rule("style"),
      "skills/review/skill.json": JSON.stringify({
        type: "skill",
        owner: "@acme",
        name: "review",
        version: "1.0.0",
        description: "The review skill",
      }),
      "skills/review/src/SKILL.md":
        "---\nname: review\ndescription: The review skill\n---\n# review\n",
    },
  });
  const request = {
    selection: { kind: "all" },
    checks,
    strict: false,
    userHome: workspace.home,
  } satisfies LocalCheckRequest & { readonly userHome: string };
  return inWorkspace(
    workspace,
    Effect.gen(function* () {
      expectResolved(yield* applySync());
      expect(convergenceOf(yield* checkLocal(request, owners))).toBe("satisfied");
      // The rules leave the declaration; their AXM region stays in the native file.
      workspace.writeSettings({ owner: "@acme", agents: ["claude-code"], skills });
      expect(convergenceOf(yield* checkLocal(request, owners))).toBe("attention-required");
    }),
  );
});
