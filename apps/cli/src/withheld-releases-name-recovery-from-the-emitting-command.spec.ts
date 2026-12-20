import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { makeOperationResult } from "@agentxm/workspace-kernel/operations";
import { releaseAgeDoc } from "./release-age-output.js";
import { operationDoc } from "./operation-view.js";
import { toPlanResult } from "./operation-output.js";
import { paintText } from "./screen/paint-text.js";
import { getAppError, withCommandRoute } from "./test-support/test-helpers.js";
import { handleInstall } from "./root/install/handler.js";
import { handleSync } from "./root/sync/handler.js";
import { handleUpdate } from "./root/update/handler.js";
import { handleWorkspaceUpdate } from "./root/update/workspace-update-handler.js";

import { defineSpecification } from "@agentxm/specification-metadata";
import { makeSpecWorkspace } from "./test-support/install-harness.js";
import { makeFileRegistry } from "@agentxm/registry-client/testing";

export const specification = defineSpecification({
  requirement: "cli/withheld-releases-name-recovery-from-the-emitting-command",
  title: "Minimum release-age decisions state their outcome and recovery",
  statement:
    "When a command holds, refuses, or explicitly allows an otherwise-too-young release under the minimum release age, its diagnostic shall state that observable outcome before the policy mechanism, preserve the release and timing evidence, name recovery routes reachable from the emitting command when action is required, and avoid naming any command the operator did not run. Machine and detailed output shall retain each exception evaluation. Ordinary output shall announce only a proposed new release in preview or a newly accepted release after a surviving commit, including releases supplied through Packs. It shall mark the affected plan or result rows and summarize distinct releases together only when the outcome, exception, scope, age window and displayed UTC eligibility minute agree. It shall identify the releases explicitly when the markers alone cannot identify them, including before confirmation. A one-time override shall name --ignore-release-age. Routine holdbacks shall be informational.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics"],
  boundaryRationale:
    "The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const SKILL = "reviewer";
const FQN = `@acme/skills/${SKILL}`;
const OVERRIDE = "--ignore-release-age";
const EXCEPTION = "minimumReleaseAgeExclude";

type SpecWorkspace = ReturnType<typeof makeSpecWorkspace>;

/**
 * An accepted, aged 1.0.0 with an unaged 2.0.0 behind it: the command keeps
 * 1.0.0 and reports the release it withheld.
 */
const heldNewerRelease = (cleanups: Array<() => void>) =>
  Effect.gen(function* () {
    const registry = makeFileRegistry();
    cleanups.push(registry.cleanup);
    registry.writeSkill(SKILL, [{ version: "1.0.0", body: "First guidance." }]);
    const workspace = makeSpecWorkspace({
      screen: { kind: "human" },
      flags: { nonInteractive: false },
      settings: { sources: [registry.source], skills: { [SKILL]: FQN } },
    });
    cleanups.push(workspace.cleanup);
    yield* handleInstall({
      type: Option.none(),
      source: Option.some(FQN),
      selectors: {},
      all: false,
      preview: false,
      bind: [],
      bindEnv: [],
      localName: Option.none(),
      bundled: false,
    }).pipe(Effect.provide(workspace.layer), Effect.orDie);
    registry.writeSkill(SKILL, [
      { version: "1.0.0", body: "First guidance." },
      { version: "2.0.0", body: "Newer guidance.", published: new Date().toISOString() },
    ]);
    workspace.streams?.log.splice(0);
    return workspace;
  });

/** An excepted release: the policy still applies, but this project allows it early. */
const allowedNewerRelease = (cleanups: Array<() => void>) =>
  Effect.gen(function* () {
    const registry = makeFileRegistry();
    cleanups.push(registry.cleanup);
    registry.writeSkill(SKILL, [{ version: "1.0.0", body: "First guidance." }]);
    const workspace = makeSpecWorkspace({
      screen: { kind: "human" },
      flags: { nonInteractive: false },
      settings: {
        sources: [registry.source],
        skills: { [SKILL]: FQN },
        minimumReleaseAgeExclude: [FQN],
      },
    });
    cleanups.push(workspace.cleanup);
    yield* handleInstall({
      type: Option.none(),
      source: Option.some(FQN),
      selectors: {},
      all: false,
      preview: false,
      bind: [],
      bindEnv: [],
      localName: Option.none(),
      bundled: false,
    }).pipe(Effect.provide(workspace.layer), Effect.orDie);
    registry.writeSkill(SKILL, [
      { version: "1.0.0", body: "First guidance." },
      { version: "2.0.0", body: "Newer guidance.", published: new Date().toISOString() },
    ]);
    workspace.streams?.log.splice(0);
    return workspace;
  });

/** A configured skill whose only release is unaged: the command refuses. */
const heldOnlyRelease = (cleanups: Array<() => void>) =>
  Effect.sync(() => {
    const registry = makeFileRegistry();
    cleanups.push(registry.cleanup);
    registry.writeSkill(SKILL, [
      { version: "1.0.0", body: "Fresh guidance.", published: new Date().toISOString() },
    ]);
    const workspace = makeSpecWorkspace({
      settings: { sources: [registry.source], skills: { [SKILL]: FQN } },
    });
    cleanups.push(workspace.cleanup);
    return workspace;
  });

/**
 * Command forms that keep an eligible release and report the withheld one.
 * The override each names is its own invocation with the one-run flag
 * appended, so a targeted form keeps the target it was given.
 */
const withholdingCommands: ReadonlyArray<{
  readonly command: string;
  readonly override: string;
  readonly others: ReadonlyArray<string>;
  readonly run: (workspace: SpecWorkspace) => Effect.Effect<void, unknown>;
}> = [
  {
    command: `axm update ${FQN}`,
    override: `axm update ${OVERRIDE} ${FQN}`,
    others: ["axm install", "axm sync", "axm skills update"],
    run: (workspace) =>
      handleUpdate({ source: Option.some(FQN), reinstall: false, preview: false }).pipe(
        withCommandRoute("update"),
        Effect.provide(workspace.layer),
      ),
  },
  {
    command: "axm skills update",
    override: `axm skills update ${OVERRIDE}`,
    others: ["axm install", "axm sync"],
    run: (workspace) =>
      handleWorkspaceUpdate({
        selector: { resourceType: "skill", source: Option.none(), nameFilters: [] },
        planName: "Update skills",
        flags: { preview: false },
      }).pipe(withCommandRoute("skills", "update"), Effect.provide(workspace.layer)),
  },
];

/** Command forms that refuse outright when the only release is withheld. */
const refusingCommands: ReadonlyArray<{
  readonly command: string;
  readonly run: (workspace: SpecWorkspace) => Effect.Effect<void, unknown>;
}> = [
  {
    command: "axm install",
    run: (workspace) =>
      handleInstall({
        type: Option.none(),
        source: Option.some(FQN),
        selectors: {},
        all: false,
        preview: false,
        bind: [],
        bindEnv: [],
        localName: Option.none(),
        bundled: false,
      }).pipe(withCommandRoute("install"), Effect.provide(workspace.layer)),
  },
  {
    command: "axm sync",
    run: (workspace) =>
      handleSync({ preview: false }).pipe(
        withCommandRoute("sync"),
        Effect.provide(workspace.layer),
      ),
  },
];

const renderedText = (workspace: SpecWorkspace): string =>
  [...(workspace.streams?.lines("stdout") ?? []), ...(workspace.streams?.lines("stderr") ?? [])]
    .join("\n")
    .replaceAll(/\s+/gu, " ");

describe("A release withheld by the minimum release age", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.effect.each(withholdingCommands)(
    "$command names its own override and the declared-exception route",
    ({ override, others, run }) =>
      Effect.gen(function* () {
        const workspace = yield* heldNewerRelease(cleanups);

        yield* run(workspace);

        const rendered = renderedText(workspace);
        expect(rendered).toContain("still in the 24h waiting period");
        expect(rendered).toContain(`rerun ${override}.`);
        expect(rendered).toContain(EXCEPTION);
        for (const other of others) {
          expect(rendered).not.toContain(other);
        }
      }),
  );

  it.effect(
    "announces a new exception conditionally in preview, once on apply and never again on convergence",
    () =>
      Effect.gen(function* () {
        const workspace = yield* allowedNewerRelease(cleanups);

        const update = (preview: boolean) =>
          handleUpdate({ source: Option.none(), reinstall: false, preview }).pipe(
            Effect.provide(workspace.layer),
          );

        yield* update(true);
        const preview = renderedText(workspace);
        expect(workspace.streams?.lines("stdout").join("\n")).toMatch(
          /reviewer .*2\.0\.0 +update ▲/u,
        );
        expect(preview).toContain(
          "1 release would use a project exception to the 24h minimum release age",
        );
        expect(preview).toContain("Normally eligible");
        expect(preview).not.toContain(EXCEPTION);
        expect(preview).not.toContain("published");
        workspace.streams?.log.splice(0);

        yield* update(false);
        const rendered = renderedText(workspace);
        expect(rendered).toContain(
          "1 release used a project exception to the 24h minimum release age",
        );
        expect(workspace.streams?.lines("stdout").join("\n")).toMatch(
          /reviewer .*2\.0\.0 +updated ▲/u,
        );
        expect(rendered).toContain("Normally eligible");
        expect(rendered).not.toContain(EXCEPTION);
        expect(rendered).not.toContain("published");
        expect(rendered).not.toContain("release skipped");
        expect(rendered).not.toContain(`Selected ${FQN}`);

        workspace.streams?.log.splice(0);
        yield* update(false);
        expect(renderedText(workspace)).not.toContain("exception");
        expect(renderedText(workspace)).not.toContain(EXCEPTION);
      }),
  );

  it.effect("marks a Pack and its new member once for the same displayed eligibility minute", () =>
    Effect.gen(function* () {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      const pack = "@acme/packs/toolkit";
      const previous = { version: "0.9.0", dependencies: {} };
      registry.writePack("toolkit", [previous]);
      const workspace = makeSpecWorkspace({
        screen: { kind: "human", columns: 120 },
        settings: {
          sources: [registry.source],
          packs: { toolkit: pack },
          minimumReleaseAgeExclude: [pack],
        },
      });
      cleanups.push(workspace.cleanup);
      yield* handleSync({ preview: false }).pipe(Effect.provide(workspace.layer));
      workspace.streams?.log.splice(0);
      const published = new Date(Date.now() - 120_000);
      published.setUTCSeconds(3, 0);
      registry.writePack("toolkit", [
        previous,
        {
          version: "1.0.0",
          dependencies: { [FQN]: "^2.0.0", "@acme/skills/steady": "^1.0.0" },
          published: published.toISOString(),
        },
      ]);
      published.setUTCSeconds(47, 0);
      registry.writeSkill(SKILL, [
        { version: "2.0.0", body: "Review.", published: published.toISOString() },
      ]);
      registry.writeSkill("steady", [{ version: "1.0.0", body: "Already aged." }]);
      yield* handleUpdate({ source: Option.none(), reinstall: false, preview: true }).pipe(
        Effect.provide(workspace.layer),
      );
      const text = workspace.streams?.lines("stdout").join("\n") ?? "";
      expect(text).toMatch(/packs\/toolkit .*1\.0\.0 +update ▲/u);
      expect(text).toMatch(/skills\/reviewer +2\.0\.0 +install ▲/u);
      expect(text).not.toMatch(/steady.*▲/u);
      expect(text).toContain(
        "2 releases would use a project exception to the 24h minimum release age",
      );
      expect(text.match(/Normally eligible/gu)).toHaveLength(1);
      expect(text.match(/toolkit/gu)).toHaveLength(1);
      expect(text.match(/reviewer/gu)).toHaveLength(1);
    }),
  );

  it("keeps distinct deadlines, scopes, windows and one-run overrides attributable without a ledger", () => {
    const release = {
      reason: "minimum-release-age",
      candidateVersion: "2.0.0",
      publishedAt: "2026-09-21T16:44:17.865Z",
      eligibleAt: "2026-09-22T16:44:17.865Z",
      minimumReleaseAgeSeconds: 86_400,
      admission: "proposed",
      dependencyPath: [],
    } as const;
    const project = { ...release, bypassCause: "exclude", exceptionScope: "project" } as const;
    const text = paintText(
      releaseAgeDoc(undefined, {
        releaseAgeBypasses: [
          { ...project, target: FQN },
          {
            ...project,
            target: "@acme/skills/later",
            publishedAt: "2026-09-21T16:45:00Z",
            eligibleAt: "2026-09-22T16:45:00Z",
          },
          { ...project, target: "@acme/skills/personal", exceptionScope: "user" },
          {
            ...project,
            target: "@acme/skills/short",
            minimumReleaseAgeSeconds: 3600,
            publishedAt: "2026-09-22T15:44:17.865Z",
          },
          { ...release, target: "@acme/skills/once", bypassCause: "ignore-flag" },
        ],
      }),
      { width: "unbounded", colors: false },
    )
      .join("\n")
      .replaceAll(/\s+/gu, " ");
    expect(text.match(/Normally eligible/gu)).toHaveLength(5);
    expect(text).toContain(`16:44 UTC ${FQN} 2.0.0`);
    expect(text).toContain("16:45 UTC @acme/skills/later 2.0.0");
    expect(text).toContain("user exception to the 24h minimum release age");
    expect(text).toContain("project exception to the 1h minimum release age");
    expect(text).toContain("--ignore-release-age for this run");
    expect(text).toContain("@acme/skills/once 2.0.0");
  });

  it("counts a release once in quiet output while retaining both routes and exact machine timestamps", () => {
    const packs = ["@acme/packs/one", "@acme/packs/two"];
    const result = makeOperationResult({
      name: "Update",
      description: Option.none(),
      mode: "apply",
      atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
      units: packs.map((id) => ({ id, label: id, state: "committed" })),
      releaseAge: {
        evaluatedAt: "2026-09-21T18:00:00Z",
        holdbacks: [],
        bypasses: packs.map((pack) => ({
          packageKey: "private-source",
          proposedBy: [pack],
          reason: "minimum-release-age",
          target: FQN,
          dependencyPath: [pack, FQN],
          candidateVersion: "2.0.0",
          publishedAt: "2026-09-21T16:44:17.865Z",
          eligibleAt: "2026-09-22T16:44:17.865Z",
          minimumReleaseAgeSeconds: 86_400,
          bypassCause: "exclude",
          exceptionScope: "project",
        })),
      },
    });
    const paint = (verbosity: "quiet" | "verbose" | "normal") =>
      paintText(operationDoc(result, { verbosity }), { width: "unbounded", colors: false }).join(
        "\n",
      );
    for (const level of ["quiet", "normal"] as const) {
      expect(paint(level)).toContain("1 release used a project exception");
      expect(paint(level).match(/reviewer 2.0.0/gu)).toHaveLength(1);
    }
    const verbose = paint("verbose");
    expect(verbose).toContain("project minimumReleaseAgeExclude");
    for (const pack of packs)
      expect(verbose).toContain(`${FQN} 2.0.0 (required by ${pack}), published`);
    const machine = toPlanResult(result);
    expect(machine.releaseAgeBypassCount).toBe(2);
    expect(machine.releaseAgeBypasses).toMatchObject(
      packs.map((pack) => ({
        admission: "admitted",
        dependencyPath: [pack, FQN],
        eligibleAt: "2026-09-22T16:44:17.865Z",
        publishedAt: "2026-09-21T16:44:17.865Z",
      })),
    );
  });

  it.each(["failed", "rolled-back", "unchanged", "skipped", "interrupted"] as const)(
    "preserves exception evidence without claiming admission for a %s Pack unit",
    (state) => {
      const result = toPlanResult(
        makeOperationResult({
          name: "Update",
          description: Option.none(),
          mode: "apply",
          atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
          units: [
            { id: "pack:toolkit", label: "packs/toolkit", state },
            { id: "rule:reviewer", label: "rules/reviewer", state: "committed" },
          ],
          releaseAge: {
            evaluatedAt: "2026-09-21T18:00:00Z",
            holdbacks: [],
            bypasses: [
              {
                packageKey: "private-source",
                proposedBy: ["pack:toolkit"],
                reason: "minimum-release-age",
                target: FQN,
                dependencyPath: ["@acme/packs/toolkit", FQN],
                candidateVersion: "2.0.0",
                publishedAt: "2026-09-21T16:44:17.865Z",
                eligibleAt: "2026-09-22T16:44:17.865Z",
                minimumReleaseAgeSeconds: 86_400,
                bypassCause: "exclude",
                exceptionScope: "project",
              },
            ],
          },
        }),
      );
      expect(result.releaseAgeBypasses).toMatchObject([
        {
          admission: "evaluated",
          target: FQN,
          candidateVersion: "2.0.0",
          exceptionScope: "project",
        },
      ]);
      expect(result.releaseAgeBypasses?.[0]).not.toHaveProperty("packageKey");
      expect(result.releaseAgeBypasses?.[0]).not.toHaveProperty("proposedBy");
      expect(releaseAgeDoc(undefined, result)).toEqual([]);
      const verbose = paintText(releaseAgeDoc(undefined, result, { detailed: true }), {
        width: 100,
        colors: false,
      }).join("\n");
      expect(verbose).toContain("evaluated without a new admission");
      expect(verbose).toContain(FQN);
      expect(verbose).not.toContain("allowed before");
    },
  );

  it.effect.each(refusingCommands)(
    "$command names both recovery routes when it refuses the only release",
    ({ run }) =>
      Effect.gen(function* () {
        const workspace = yield* heldOnlyRelease(cleanups);

        const failure = yield* run(workspace).pipe(Effect.flip);

        const error = getAppError(failure);
        expect(error.detail).toContain("minimum release age");
        const guidance = (error.suggestions ?? [])
          .map((suggestion) => `${suggestion.description} ${suggestion.cmd ?? ""}`)
          .join(" ");
        expect(guidance).toContain(EXCEPTION);
        expect(guidance).toContain(OVERRIDE);
        // The refusal speaks of "this command", so it can name no other.
        expect(guidance).not.toContain("axm ");
      }),
  );
});
