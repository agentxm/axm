import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as FileSystem from "effect/FileSystem";
import type * as Scope from "effect/Scope";
import type * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  LockfileSchema,
  parseLockfileToml,
  ManagedOutputPathSchema,
} from "@agentxm/workspace-kernel/workspace-state";
import { readContainerReceipts } from "@agentxm/workspace-kernel/locations";
import {
  deriveOperationOutcome,
  countUnitStates,
  previewPlanExecution,
  type OperationResult,
  type PlanExecution,
} from "@agentxm/workspace-kernel/operations";
import { interactiveOnlyPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { defineSpecification } from "@agentxm/specification-metadata";

import { makeLifecycleFixture, type LifecycleFixture } from "./testing.js";
import {
  makeFileRegistry,
  type FileRegistry,
  type RegistrySkillVersion,
  type RegistrySubagentVersion,
} from "@agentxm/registry-client/testing";
import { InstallExtensions, type InstallExtensionsRequest } from "./install/install-extensions.js";
import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
} from "../testing/install-world.js";
import { UpdateExtensions, type UpdateRequest } from "./update/update-extensions.js";
import { configuredUpdateRequest, targetedUpdateRequest } from "./update/test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/publisher-changes-require-interactive-approval",
  title: "Accepting a Registry extension from a different publisher needs a person's approval",
  statement:
    "When an apply would replace an accepted Registry binding with one published under a different publisher for the same extension, every route that can make that acceptance shall report the change in preview without changing anything, shall stop as approval required naming interactive approval when no prompt can open, and shall record the new binding only after a person approves it at a prompt; an acceptance under the same publisher, or a first acceptance, shall not be treated as such a change.",
  class: "functional",
  role: "experience",
  goals: ["trustworthy-distribution", "workspace-intent-fidelity"],
  boundaryRationale:
    "Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.",
  boundary: "platform",
  methods: ["example", "decision-table"],
  derivedFrom: [
    "cli/update/preview-is-pure",
    "cli/install/preview-is-pure",
    "cli/skills/update/preview-is-pure",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const SKILL = "review";
const FQN = `@acme/skills/${SKILL}`;
const ACCEPTED_BINDING = "hbnd_test";
const REPUBLISHED_BINDING = "hbnd_other";
const CONDITION = "publisher-ownership-change";
const FIRST: RegistrySkillVersion = { version: "1.0.0", body: "First guidance." };
const SECOND: RegistrySkillVersion = { version: "2.0.0", body: "Second guidance." };

const decodeLockfile = Schema.decodeUnknownEffect(LockfileSchema);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Republish an extension's Registry index under a different publisher binding. */
const republishUnderBinding = (
  registry: FileRegistry,
  plural: string,
  name: string,
  binding: string,
): void => {
  const indexPath = nodePath.join(registry.root, "extensions", "@acme", plural, name, "index.json");
  const index: unknown = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  if (!isRecord(index)) throw new Error(`Registry index for ${name} is not an object`);
  fs.writeFileSync(
    indexPath,
    `${JSON.stringify({ ...index, publisherBindingId: binding }, null, 2)}\n`,
  );
};

const publisherCondition = expect.objectContaining({
  level: "confirmable",
  consent: "interactive-only",
  id: CONDITION,
});

/** No route that can accept a publisher change offers a preapproval flag. */
const interactiveOnlyApply: PlanExecution = interactiveOnlyPlanExecution({
  command: ["update"],
  arguments: [],
});

const resolveInstall = (request: InstallExtensionsRequest, execution: PlanExecution) =>
  Effect.gen(function* () {
    const candidate = yield* InstallExtensions.prepare(request);
    const result = yield* InstallExtensions.previewOrApply(candidate, execution);
    if (result.operationResult.units.every((unit) => unit.state !== "committed")) {
      expect(result.installedSkills).toEqual([]);
    }
    return result.operationResult;
  });

const resolveUpdate = (request: UpdateRequest, execution: PlanExecution) =>
  Effect.gen(function* () {
    const candidate = yield* UpdateExtensions.prepare(request);
    if (candidate.outcome === "nothing-configured") {
      throw new Error(`Expected an operation to resolve: ${candidate.message}`);
    }
    return yield* UpdateExtensions.previewOrApply(candidate, execution).pipe(
      Effect.map((result) => result.operationResult),
    );
  });

const INSTALL_ROUTE = "skills install with a changed version constraint";

/**
 * Every route that can accept a Registry binding for an already-accepted
 * extension. They differ in how the subject is named, not in what accepting
 * it means, so the rule is shown once over every accepting route.
 */
const affectedRoutes: ReadonlyArray<{
  readonly route: string;
  /**
   * Runs the route inside the fixture's own service composition, so each
   * entry erases its route-specific requirements at the same boundary and
   * the table stays one uniform shape.
   */
  readonly run: (
    workspace: LifecycleFixture,
    execution: PlanExecution,
  ) => Effect.Effect<OperationResult, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope>;
}> = [
  {
    route: "skills update",
    run: (workspace, execution) =>
      workspace.provide(resolveUpdate(configuredUpdateRequest({ type: "skill" }), execution)),
  },
  {
    route: "update targeted at the extension",
    run: (workspace, execution) =>
      workspace.provide(resolveUpdate(targetedUpdateRequest({ source: FQN }), execution)),
  },
  {
    route: "targeted update --reinstall",
    run: (workspace, execution) =>
      workspace.provide(
        resolveUpdate(targetedUpdateRequest({ source: FQN, reinstall: true }), execution),
      ),
  },
  {
    route: "configured skills update --reinstall",
    run: (workspace, execution) =>
      workspace.provide(
        resolveUpdate(configuredUpdateRequest({ type: "skill", reinstall: true }), execution),
      ),
  },
  {
    route: INSTALL_ROUTE,
    run: (workspace, execution) =>
      workspace.provide(
        resolveInstall(
          installRequest({ type: "skill", subject: { kind: "source", source: `${FQN}@^2.0.0` } }),
          execution,
        ),
      ),
  },
];

/**
 * Each route above settles its own candidate, so preview shows every route
 * raising the condition. Stopping and approving then run through the shared
 * consent gate of the install or update use case, so one route per use case
 * shows each, with plain and --reinstall updates split between them.
 */
const gatedRoutes = (...routes: ReadonlyArray<string>) =>
  affectedRoutes.filter(({ route }) => routes.includes(route));

describe("Publisher changes", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("checks the accepted publisher under the local MCP connection name", () =>
    Effect.gen(function* () {
      const { registry, workspace, cleanup } = makeInstallWorld();
      cleanups.push(cleanup);
      registry.writeMcp("context", [{ version: "1.0.0" }]);
      const request = (version: string) =>
        installRequest({
          type: "mcp-server",
          subject: { kind: "source", source: `@acme/mcps/context@${version}` },
          localName: "work-context",
        });
      const installed = yield* workspace.provide(
        applyInstallAcceptingExecutionChanges(request("^1.0.0")),
      );
      expect(deriveOperationOutcome(installed)).toBe("applied");
      registry.writeMcp("context", [{ version: "2.0.0" }, { version: "1.0.0" }]);
      republishUnderBinding(registry, "mcps", "context", REPUBLISHED_BINDING);

      const before = workspace.snapshot();
      const changed = request("^2.0.0");
      const preview = yield* workspace.provide(resolveInstall(changed, previewPlanExecution));
      expect(preview.riskConditions).toEqual(expect.arrayContaining([publisherCondition]));
      // Accept the independent execution change. The publisher still needs a person.
      const applied = yield* workspace.provide(applyInstallAcceptingExecutionChanges(changed));
      expect(applied.blocking?.class).toBe("approval-required");
      expect(workspace.snapshot()).toEqual(before);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect.each(["configured", "targeted"] as const)(
    "%s Pack reinstall checks the current publisher of an accepted member",
    (route) =>
      Effect.gen(function* () {
        const registry = makeFileRegistry();
        cleanups.push(registry.cleanup);
        registry.writeSkill(SKILL, [FIRST]);
        registry.writePack("toolkit", [
          {
            version: "1.0.0",
            dependencies: { [FQN]: "^1.0.0" },
          },
        ]);
        const workspace = makeLifecycleFixture({
          sources: "live",
          settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
        });
        cleanups.push(workspace.cleanup);
        yield* workspace.provide(
          resolveInstall(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: "@acme/packs/toolkit" },
            }),
            interactiveOnlyApply,
          ),
        );
        republishUnderBinding(registry, "skills", SKILL, REPUBLISHED_BINDING);
        const before = workspace.snapshot();
        const request =
          route === "configured"
            ? configuredUpdateRequest({ type: "pack", reinstall: true })
            : targetedUpdateRequest({ source: "@acme/packs/toolkit", reinstall: true });
        const preview = yield* workspace.provide(resolveUpdate(request, previewPlanExecution));
        expect(preview.riskConditions).toEqual(expect.arrayContaining([publisherCondition]));
        expect(workspace.snapshot()).toEqual(before);
        const applied = yield* workspace.provide(resolveUpdate(request, interactiveOnlyApply));
        expect(deriveOperationOutcome(applied)).toBe("blocked");
        expect(applied.blocking?.class).toBe("approval-required");
        expect(workspace.snapshot()).toEqual(before);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  /**
   * A workspace that accepted the skill under one publisher binding, after
   * which the Registry republishes it — newer version first, as the index
   * orders versions — under another binding.
   */
  const acceptedThenRepublished = (options: Parameters<typeof makeLifecycleFixture>[0] = {}) =>
    Effect.gen(function* () {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSkill(SKILL, [FIRST]);
      const workspace = makeLifecycleFixture({
        ...options,
        sources: "live",
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          sources: [registry.source],
          ...options.settings,
        },
      });
      cleanups.push(workspace.cleanup);
      yield* workspace.provide(
        resolveInstall(
          installRequest({ subject: { kind: "source", source: FQN } }),
          interactiveOnlyApply,
        ),
      );
      expect(workspace.readFile("axm.lock")).toContain(`publisher = "${ACCEPTED_BINDING}"`);
      registry.writeSkill(SKILL, [SECOND, FIRST]);
      republishUnderBinding(registry, "skills", SKILL, REPUBLISHED_BINDING);
      const before = workspace.snapshot();
      return { registry, workspace, before };
    });

  it.effect.each(affectedRoutes)(
    "$route reports the publisher change in preview and changes nothing",
    ({ run }) =>
      Effect.gen(function* () {
        const { workspace, before } = yield* acceptedThenRepublished();

        const operationResult = yield* run(workspace, previewPlanExecution);

        expect(workspace.snapshot()).toEqual(before);
        expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
        expect(deriveOperationOutcome(operationResult)).toBe("previewed");
        expect(operationResult.riskConditions).toEqual(
          expect.arrayContaining([publisherCondition]),
        );
        expect(workspace.readFile("axm.lock")).toContain(`publisher = "${ACCEPTED_BINDING}"`);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect.each(gatedRoutes("update targeted at the extension", INSTALL_ROUTE))(
    "$route stops as approval required naming interactive approval when no prompt can open",
    ({ run }) =>
      Effect.gen(function* () {
        const { workspace, before } = yield* acceptedThenRepublished();

        const operationResult = yield* run(workspace, interactiveOnlyApply);

        expect(workspace.snapshot()).toEqual(before);
        expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
        expect(deriveOperationOutcome(operationResult)).toBe("blocked");
        expect(countUnitStates(operationResult.units).committed).toBe(0);
        expect(operationResult.blocking).toMatchObject({
          class: "approval-required",
          subject: CONDITION,
          detail: expect.stringContaining("Interactive approval is required"),
          escape: { description: expect.stringContaining("Approve interactively") },
        });
        // No route that can accept a publisher change offers advance approval.
        expect(JSON.stringify(operationResult.blocking)).not.toContain("--yes");
        expect(workspace.readFile("axm.lock")).toContain(`publisher = "${ACCEPTED_BINDING}"`);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect.each(gatedRoutes("configured skills update --reinstall", INSTALL_ROUTE))(
    "$route records the new binding only after a person approves at a prompt",
    ({ run }) =>
      Effect.gen(function* () {
        const { workspace } = yield* acceptedThenRepublished({
          confirmation: { available: true, answer: "approved" },
        });

        const operationResult = yield* run(workspace, interactiveOnlyApply);

        expect(workspace.interactionState().confirmApplyChangesCalls).toHaveLength(1);
        expect(deriveOperationOutcome(operationResult)).toBe("applied");
        expect(workspace.readFile("axm.lock")).toContain(`publisher = "${REPUBLISHED_BINDING}"`);
        expect(workspace.readFile("axm.lock")).not.toContain(`publisher = "${ACCEPTED_BINDING}"`);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("a newer version from the same publisher is accepted without any approval", () =>
    Effect.gen(function* () {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSkill(SKILL, [FIRST]);
      const workspace = makeLifecycleFixture({
        sources: "live",
        settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
      });
      cleanups.push(workspace.cleanup);
      yield* workspace.provide(
        resolveInstall(
          installRequest({ subject: { kind: "source", source: FQN } }),
          interactiveOnlyApply,
        ),
      );
      registry.writeSkill(SKILL, [SECOND, FIRST]);

      const operationResult = yield* workspace.provide(
        resolveUpdate(configuredUpdateRequest({ type: "skill" }), interactiveOnlyApply),
      );

      expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
      expect(deriveOperationOutcome(operationResult)).toBe("applied");
      expect(countUnitStates(operationResult.units).committed).toBe(1);
      expect(JSON.stringify(operationResult.riskConditions ?? [])).not.toContain(CONDITION);
      expect(workspace.readFile("axm.lock")).toContain('version = "2.0.0"');
      expect(workspace.readFile("axm.lock")).toContain(`publisher = "${ACCEPTED_BINDING}"`);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("a first acceptance binds the publisher without any approval", () =>
    Effect.gen(function* () {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSkill(SKILL, [FIRST]);
      const workspace = makeLifecycleFixture({
        sources: "live",
        settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
      });
      cleanups.push(workspace.cleanup);

      const operationResult = yield* workspace.provide(
        resolveInstall(
          installRequest({ subject: { kind: "source", source: FQN } }),
          interactiveOnlyApply,
        ),
      );

      expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
      expect(deriveOperationOutcome(operationResult)).toBe("applied");
      expect(countUnitStates(operationResult.units).committed).toBe(1);
      expect(JSON.stringify(operationResult.riskConditions ?? [])).not.toContain(CONDITION);
      expect(workspace.readFile("axm.lock")).toContain(`publisher = "${ACCEPTED_BINDING}"`);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

// The Subagent branch has its own manager and native document adapter. Start
// with real accepted content so a version-only update cannot satisfy trust.
const SUBAGENT = "researcher";
const UNRELATED_SUBAGENT = "unrelated-researcher";
const UNRELATED_BINDING = "hbnd_unrelated";
const UNRELATED: RegistrySubagentVersion = {
  version: "1.0.0",
  body: "Keep this independent research guidance.",
};
const subagentCanonical = (registry: FileRegistry) =>
  fileRegistryPackagePath(registry, "subagents", SUBAGENT);
const SUBAGENT_NATIVE = `.claude/agents/${SUBAGENT}.md`;

const expectSubagentContent = (
  registry: FileRegistry,
  workspace: LifecycleFixture,
  name: string,
  publication: RegistrySubagentVersion,
): void => {
  const canonical = fileRegistryPackagePath(registry, "subagents", name);
  const manifest: unknown = JSON.parse(workspace.readFile(`${canonical}/subagent.json`));
  expect(manifest).toMatchObject({
    owner: "@acme",
    type: "subagent",
    name,
    version: publication.version,
  });
  expect(workspace.readFile(`${canonical}/src/${name}.md`)).toBe(`${publication.body}\n`);
  const native = workspace.readFile(`.claude/agents/${name}.md`);
  expect(native).toContain(`name: ${name}`);
  expect(native).toContain(publication.body);
};

/**
 * Keep every entry except the explicitly updated canonical package, its
 * native file, insertion receipts, and the lockfile. Updating content expires
 * the insertion proof for that content. The lockfile is compared separately after
 * replacing only this Subagent's accepted row with its prior value.
 */
const outsideSubagentUpdate = (
  registry: FileRegistry,
  snapshot: Readonly<Record<string, string>>,
): ReadonlyArray<readonly [string, string]> =>
  Object.entries(snapshot).filter(
    ([relative]) =>
      relative !== "axm.lock" &&
      relative !== ".axm/projection-containers.json" &&
      relative !== subagentCanonical(registry) &&
      !relative.startsWith(`${subagentCanonical(registry)}/`) &&
      relative !== SUBAGENT_NATIVE,
  );

describe("Publisher changes through typed Subagent update", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const acquiredThenRepublished = (interactive: boolean) =>
    Effect.gen(function* () {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSubagent(SUBAGENT, [FIRST]);
      registry.writeSubagent(UNRELATED_SUBAGENT, [UNRELATED]);
      republishUnderBinding(registry, "subagents", UNRELATED_SUBAGENT, UNRELATED_BINDING);

      const pending: { run?: () => void } = {};
      const workspace = makeLifecycleFixture({
        sources: "live",
        settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
        ...(interactive
          ? {
              confirmation: {
                available: true,
                answer: "approved" as const,
                // The answer is still pending here. Neither the changed
                // binding nor any protected workspace write may precede it.
                onConfirm: () => pending.run?.(),
              },
            }
          : {}),
      });
      cleanups.push(workspace.cleanup);

      for (const name of [SUBAGENT, UNRELATED_SUBAGENT]) {
        yield* workspace.provide(
          resolveInstall(
            installRequest({ subject: { kind: "source", source: `@acme/subagents/${name}` } }),
            interactiveOnlyApply,
          ),
        );
      }
      // First acceptance needs no publisher-change approval and produces real
      // canonical and native files before the Registry changes its publisher.
      expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
      expectSubagentContent(registry, workspace, SUBAGENT, FIRST);
      expectSubagentContent(registry, workspace, UNRELATED_SUBAGENT, UNRELATED);
      const lockBefore = yield* decodeLockfile(
        parseLockfileToml(workspace.readFile("axm.lock")).document,
      );
      expect(lockBefore.subagents?.[SUBAGENT]).toMatchObject({
        source: { type: "registry" },
        identity: { owner: "@acme", name: SUBAGENT },
        resolved: { version: FIRST.version, publisherBindingId: ACCEPTED_BINDING },
      });
      expect(lockBefore.subagents?.[UNRELATED_SUBAGENT]).toMatchObject({
        source: { type: "registry" },
        identity: { name: UNRELATED_SUBAGENT },
        resolved: { publisherBindingId: UNRELATED_BINDING },
      });
      workspace.writeFile(
        ".claude/agents/personal-notes.md",
        "---\nname: personal-notes\ndescription: Personal notes.\n---\n\nKeep this unowned file exactly as written.\n",
      );
      registry.writeSubagent(SUBAGENT, [SECOND, FIRST]);
      republishUnderBinding(registry, "subagents", SUBAGENT, REPUBLISHED_BINDING);
      const before = workspace.snapshot();
      pending.run = () => {
        expectSubagentContent(registry, workspace, SUBAGENT, FIRST);
        const currentLock = Schema.decodeUnknownSync(LockfileSchema)(
          parseLockfileToml(workspace.readFile("axm.lock")).document,
        );
        expect(currentLock).toMatchObject({
          subagents: { [SUBAGENT]: { resolved: { publisherBindingId: ACCEPTED_BINDING } } },
        });
        expect(workspace.snapshot()).toEqual(before);
      };
      return { registry, workspace, before, lockBefore };
    });

  const updateSubagent = (workspace: LifecycleFixture) =>
    workspace.provide(
      resolveUpdate(configuredUpdateRequest({ type: "subagent" }), interactiveOnlyApply),
    );

  it.effect(
    "unattended Subagent update preserves the accepted binding and all protected state",
    () =>
      Effect.gen(function* () {
        const { registry, workspace, before, lockBefore } = yield* acquiredThenRepublished(false);

        const operationResult = yield* updateSubagent(workspace);

        expect(workspace.snapshot()).toEqual(before);
        expect(
          yield* decodeLockfile(parseLockfileToml(workspace.readFile("axm.lock")).document),
        ).toEqual(lockBefore);
        expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
        expect(deriveOperationOutcome(operationResult)).toBe("blocked");
        expect(countUnitStates(operationResult.units).committed).toBe(0);
        expect(operationResult.blocking).toMatchObject({
          class: "approval-required",
          subject: CONDITION,
          detail: expect.stringContaining("Interactive approval is required"),
          escape: { description: expect.stringContaining("Approve interactively") },
        });
        expect(JSON.stringify(operationResult.blocking)).not.toContain("--yes");
        expectSubagentContent(registry, workspace, SUBAGENT, FIRST);
        expect(workspace.readFile(SUBAGENT_NATIVE)).not.toContain(SECOND.body);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "approved Subagent update records the new binding and content without changing unrelated state",
    () =>
      Effect.gen(function* () {
        const { registry, workspace, before, lockBefore } = yield* acquiredThenRepublished(true);
        const receiptsBefore = yield* readContainerReceipts(nodePath.join(workspace.root, ".axm"));

        const operationResult = yield* updateSubagent(workspace);

        expect(workspace.interactionState().confirmApplyChangesCalls).toHaveLength(1);
        expect(deriveOperationOutcome(operationResult)).toBe("applied");
        const lockAfter = yield* decodeLockfile(
          parseLockfileToml(workspace.readFile("axm.lock")).document,
        );
        expect(lockAfter.subagents?.[SUBAGENT]).toMatchObject({
          source: { type: "registry" },
          identity: { owner: "@acme", name: SUBAGENT },
          resolved: { version: SECOND.version, publisherBindingId: REPUBLISHED_BINDING },
        });
        expectSubagentContent(registry, workspace, SUBAGENT, SECOND);
        expect(workspace.readFile(SUBAGENT_NATIVE)).not.toContain(FIRST.body);
        // Only the updated Subagent's resolution and the projection row of its
        // rewritten native file change.
        const withoutUpdatedRow = (lock: typeof lockAfter) => ({
          ...lock.projections,
          subagents: Object.entries(lock.projections?.subagents?.units ?? {}).filter(
            ([unit]) => unit !== SUBAGENT_NATIVE,
          ),
        });
        expect(
          lockAfter.projections?.subagents?.units[ManagedOutputPathSchema.make(SUBAGENT_NATIVE)],
        ).not.toEqual(
          lockBefore.projections?.subagents?.units[ManagedOutputPathSchema.make(SUBAGENT_NATIVE)],
        );
        expect({
          ...lockAfter,
          subagents: { ...lockAfter.subagents, [SUBAGENT]: lockBefore.subagents?.[SUBAGENT] },
          projections: withoutUpdatedRow(lockAfter),
        }).toEqual({ ...lockBefore, projections: withoutUpdatedRow(lockBefore) });
        expect(outsideSubagentUpdate(registry, workspace.snapshot())).toEqual(
          outsideSubagentUpdate(registry, before),
        );
        const unrelatedTarget = nodePath.join(
          workspace.root,
          ".claude/agents",
          `${UNRELATED_SUBAGENT}.md`,
        );
        const receiptsAfter = yield* readContainerReceipts(nodePath.join(workspace.root, ".axm"));
        expect(
          receiptsAfter.entries.filter((entry) => entry.identity.physicalPath === unrelatedTarget),
        ).toEqual(
          receiptsBefore.entries.filter((entry) => entry.identity.physicalPath === unrelatedTarget),
        );
        expectSubagentContent(registry, workspace, UNRELATED_SUBAGENT, UNRELATED);
      }).pipe(Effect.provide(NodeServices.layer)),
  );
});
