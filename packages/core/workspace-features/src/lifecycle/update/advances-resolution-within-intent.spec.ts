import { applySync } from "../../testing/sync-fixture.js";
import * as Schema from "effect/Schema";
import { LockfileSchema, parseLockfileToml } from "@agentxm/workspace-kernel/workspace-state";
import { fileRegistryPackagePath } from "../../testing/install-world.js";
import * as DateTime from "effect/DateTime";
import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  countUnitStates,
  deriveOperationOutcome,
  releaseAgeAdmissions,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import { defineSpecification } from "@agentxm/specification-metadata";
import { extensionRefName } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { ReleaseAgePosture } from "@agentxm/workspace-kernel/resolution";
import { SourceHostProviders } from "@agentxm/workspace-kernel/sources";
import { PlanSources } from "@agentxm/workspace-kernel/planning";

import { makeLifecycleFixture, type LifecycleFixture } from "../testing.js";
import { makeGitSkillRepository } from "../../testing/git-repositories.js";
import { writeLocalSkillPackage } from "../../testing/local-packages.js";
import {
  makeFileRegistry,
  type FileRegistry,
  type RegistrySkillVersion,
} from "@agentxm/registry-client/testing";
import { readSettings } from "../install/test-helpers.js";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { applyInstall, installRequest, makeInstallWorld } from "../../testing/install-world.js";
import {
  SHARED_MEMBER,
  SHARED_MEMBER_PACKS,
  SHARED_MEMBER_PIN,
  SHARED_SUBAGENT,
  SHARED_SUBAGENT_PACKS,
  publishSharedMemberScenario,
  publishSharedSubagentScenario,
  sharedMemberBody,
  sharedMemberSettings,
  sharedSubagentSettings,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import {
  applyUpdate,
  previewUpdate,
  configuredUpdateRequest,
  expectResolved,
  targetedUpdateRequest,
} from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

const lockSkill = (raw: string, name: string): unknown => {
  const parsed: unknown = Schema.decodeUnknownSync(LockfileSchema)(parseLockfileToml(raw).document);
  if (typeof parsed !== "object" || parsed === null || !("skills" in parsed)) return undefined;
  if (typeof parsed.skills !== "object" || parsed.skills === null) return undefined;
  return Object.entries(parsed.skills).find(([key]) => key === name)?.[1];
};

export const specification = defineSpecification({
  requirement: "cli/update/advances-resolution-within-intent",
  title: "Update advances the accepted resolution within durable intent",
  statement:
    "Update of a desired Registry extension shall advance its accepted resolution and realized content to the newest version within its effective constraint — the intersection of its durable direct constraint with the range of every Pack that requires it — without changing axm.json or any other extension, shall be a no-op when already current, and when that intersection admits no version shall change nothing and report a conflict naming every contributor. Every type-group spelling of update shall be the root sweep narrowed to one type, so a range never selects a yanked release, a release under the minimum age is taken only under a declared exception or the one-shot override and is otherwise reported as held, an exception on an already accepted release remains an evaluation even when another member of its Pack advances, an unchanged resolution leaves missing or edited content untouched, and an entry pinned to a Git tag or commit is held unchanged while a newer tag is reported, while an entry that follows a Git branch is a no-op that acquires nothing while it is current and its branch has not moved, and advances to the commit the branch moved to once it moves. A bare declaration, one qualified by the configured Registry it binds to, and one qualified by another alias of the same endpoint shall advance identically and keep the author's spelling, while a binding that moves to another Registry endpoint between planning and apply shall commit nothing.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption", "workspace-intent-fidelity", "safe-repetition"],
  boundaryRationale:
    "Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["workspace/desired-state/effective-constraint-has-one-owner"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const REVIEW = "code-review";
const FQN = `@acme/skills/${REVIEW}`;
const UNRELATED = "release-notes";
const canonicalSkillDocument = (registry: FileRegistry) =>
  `${fileRegistryPackagePath(registry, "skills", REVIEW)}/src/SKILL.md`;

const firstVersion: RegistrySkillVersion = { version: "1.0.0", body: "First guidance." };

it.effect("updates a member within a missing acquired Pack's accepted constraint", () => {
  const { workspace, registry, cleanup } = makeInstallWorld();
  registry.writeSkill(REVIEW, [firstVersion]);
  registry.writePack("toolkit", [{ version: "1.0.0", dependencies: { [FQN]: "^1.0.0" } }]);
  return workspace
    .provide(
      Effect.gen(function* () {
        yield* applyInstall(
          installRequest({
            type: "pack",
            subject: { kind: "source", source: "@acme/packs/toolkit@^1.0.0" },
          }),
        );
        fs.rmSync(
          nodePath.join(workspace.root, fileRegistryPackagePath(registry, "packs", "toolkit")),
          {
            recursive: true,
          },
        );
        registry.writeSkill(REVIEW, [
          firstVersion,
          { version: "1.1.0", body: "Compatible guidance." },
          { version: "2.0.0", body: "Outside the accepted Pack constraint." },
        ]);
        const before = workspace.snapshot();
        const sources = yield* SourceHostProviders;
        const planSources = yield* PlanSources;
        yield* Effect.gen(function* () {
          const request = targetedUpdateRequest({ source: FQN });
          const preview = expectResolved(yield* previewUpdate(request));
          expect(deriveOperationOutcome(preview), JSON.stringify(preview)).toBe("previewed");
          expect(workspace.snapshot()).toEqual(before);
          const applied = expectResolved(yield* applyUpdate(request));
          expect(deriveOperationOutcome(applied), JSON.stringify(applied)).toBe("applied");
          expect(lockSkill(workspace.readFile("axm.lock"), REVIEW)).toMatchObject({
            resolved: { version: "1.1.0" },
          });
          expect(workspace.readFile(canonicalSkillDocument(registry))).toContain(
            "Compatible guidance.",
          );
          expect(workspace.exists(fileRegistryPackagePath(registry, "packs", "toolkit"))).toBe(
            false,
          );
        }).pipe(
          Effect.provideService(SourceHostProviders, {
            ...sources,
            fetch: (ref) =>
              ref.type === "pack"
                ? Effect.die("Update planning must not fetch accepted Pack declarations")
                : sources.fetch(ref),
          }),
          Effect.provideService(PlanSources, {
            ...planSources,
            acquire: (ref) =>
              ref.type === "pack"
                ? Effect.die("Update planning must not acquire accepted Pack declarations")
                : planSources.acquire(ref),
          }),
        );
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});

/** The two spellings of one Registry binding a direct declaration may carry. */
const DECLARATION_SPELLINGS = ["bare", "registry-qualified", "alias-qualified"] as const;
type DeclarationSpelling = (typeof DECLARATION_SPELLINGS)[number];

/** The configured alias every scenario declares for its Registry's own endpoint. */
const ALIAS = "alias";

/**
 * A Registry locator spelled bare, qualified by the configured source it
 * binds to, or qualified by another alias of that source's endpoint.
 */
const spelled = (locator: string, spelling: DeclarationSpelling, sourceName: string): string =>
  spelling === "bare"
    ? locator
    : `${spelling === "alias-qualified" ? ALIAS : sourceName}:${locator}`;

/** The workspace's configured sources, with a second alias of the Registry's endpoint. */
const withRegistryAlias = (
  settings: Readonly<Record<string, unknown>>,
  registry: FileRegistry,
) => ({
  ...settings,
  sources: [
    ...(Array.isArray(settings["sources"]) ? settings["sources"] : []),
    { ...registry.source, name: ALIAS, location: registry.url },
  ],
});

/** `axm skills update <name>`: the configured sweep narrowed to one skill. */
const typeGroupSkillUpdate = (name: string) =>
  applyUpdate(configuredUpdateRequest({ type: "skill", nameFilters: [name] }));

/** `axm subagents update <name>`: the configured sweep narrowed to one subagent. */
const typeGroupSubagentUpdate = (name: string) =>
  applyUpdate(configuredUpdateRequest({ type: "subagent", nameFilters: [name] }));

/**
 * Every spelling under the targeted route and under the configured sweep, every
 * route, and the exact pin (a no-op) under both targeted and configured routes.
 */
const packUpdateRows: ReadonlyArray<{
  readonly mode: "targeted" | "root" | "typed";
  readonly spelling: DeclarationSpelling;
  readonly range: "1.0.0" | "^1.0.0" | ">=1.0.0 <2.0.0";
}> = [
  { mode: "targeted", spelling: "bare", range: "^1.0.0" },
  { mode: "targeted", spelling: "registry-qualified", range: "1.0.0" },
  { mode: "targeted", spelling: "alias-qualified", range: ">=1.0.0 <2.0.0" },
  { mode: "root", spelling: "bare", range: ">=1.0.0 <2.0.0" },
  { mode: "root", spelling: "alias-qualified", range: "1.0.0" },
  { mode: "typed", spelling: "registry-qualified", range: "^1.0.0" },
];

for (const { mode, spelling, range } of packUpdateRows)
  it.effect(`${mode} Pack update keeps its ${spelling} ${range} constraint and spelling`, () => {
    const { workspace, registry, cleanup } = makeInstallWorld();
    const dependencies = { "@acme/skills/member": "^1.0.0" };
    registry.writeSkill("member", [{ version: "1.0.0", body: "Member guidance." }]);
    registry.writePack("toolkit", [{ version: "1.0.0", dependencies }]);
    return workspace
      .provide(
        Effect.gen(function* () {
          workspace.writeFile(
            "axm.json",
            JSON.stringify(withRegistryAlias(readSettings(workspace), registry)),
          );
          yield* applyInstall(
            installRequest({
              type: "pack",
              subject: {
                kind: "source",
                source: spelled(`@acme/packs/toolkit@${range}`, spelling, registry.source.name),
              },
            }),
          );
          const settingsBefore = workspace.readFile("axm.json");
          registry.writePack("toolkit", [
            { version: "1.0.0", dependencies },
            { version: "1.1.0", dependencies },
            { version: "2.0.0", dependencies },
          ]);
          const request =
            mode === "targeted"
              ? targetedUpdateRequest({ source: "@acme/packs/toolkit" })
              : configuredUpdateRequest(
                  mode === "typed" ? { type: "pack", nameFilters: ["toolkit"] } : {},
                );
          const before = workspace.snapshot();
          expect(deriveOperationOutcome(expectResolved(yield* previewUpdate(request)))).toBe(
            "previewed",
          );
          expect(workspace.snapshot()).toEqual(before);
          const applied = expectResolved(yield* applyUpdate(request));
          expect(deriveOperationOutcome(applied), JSON.stringify(applied)).toBe(
            range === "1.0.0" ? "no-op" : "applied",
          );
          expect(workspace.readFile("axm.lock")).toContain(
            `version = "${range === "1.0.0" ? "1.0.0" : "1.1.0"}"`,
          );
          expect(workspace.readFile("axm.lock")).not.toContain('version = "2.0.0"');
          expect(workspace.readFile("axm.json")).toBe(settingsBefore);
          const current = workspace.snapshot();
          expect(deriveOperationOutcome(expectResolved(yield* applyUpdate(request)))).toBe("no-op");
          expect(workspace.snapshot()).toEqual(current);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  });

it.effect(
  "admits only the advancing release within an excepted Pack and retains evidence on repeat",
  () => {
    const pack = "@acme/packs/toolkit";
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { minimumReleaseAgeExclude: [pack] },
    });
    const request = configuredUpdateRequest({});
    return workspace
      .provide(
        Effect.gen(function* () {
          const published = DateTime.formatIso(yield* DateTime.now);
          const first = { version: "1.0.0", body: "First guidance.", published };
          registry.writeSkill(REVIEW, [first]);
          registry.writePack("toolkit", [
            { version: "1.0.0", dependencies: { [FQN]: "^1.0.0" }, published },
          ]);
          yield* applyInstall(
            installRequest({ type: "pack", subject: { kind: "source", source: pack } }),
          );
          registry.writeSkill(REVIEW, [
            first,
            { version: "1.1.0", body: "More guidance.", published },
          ]);

          const before = workspace.snapshot();
          for (const memberRequest of [
            targetedUpdateRequest({ source: FQN }),
            configuredUpdateRequest({ type: "skill" }),
          ]) {
            const member = expectResolved(yield* previewUpdate(memberRequest));
            expect(releaseAgeAdmissions(member), JSON.stringify(member)).toMatchObject([
              {
                target: FQN,
                admission: "proposed",
                candidateVersion: "1.1.0",
                bypassCause: "exclude",
                exceptionScope: "project",
              },
            ]);
          }
          const preview = expectResolved(yield* previewUpdate(request));
          expect(releaseAgeAdmissions(preview)).toMatchObject([
            { target: pack, admission: "evaluated" },
            { target: FQN, admission: "proposed" },
          ]);
          expect(workspace.snapshot()).toEqual(before);
          const applied = expectResolved(yield* applyUpdate(request));
          expect(releaseAgeAdmissions(applied)).toMatchObject([
            { target: pack, admission: "evaluated" },
            { target: FQN, admission: "admitted" },
          ]);
          expect(workspace.readFile("axm.lock")).toContain('version = "1.1.0"');
          const repeat = expectResolved(yield* applyUpdate(request));
          expect(deriveOperationOutcome(repeat)).toBe("no-op");
          expect(releaseAgeAdmissions(repeat)).toMatchObject([
            { target: pack, admission: "evaluated" },
            { target: FQN, admission: "evaluated" },
          ]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
);

it.effect(
  "a type-group subagent update preserves the declared range while advancing within it",
  () => {
    const { workspace, registry, cleanup } = makeInstallWorld();
    const name = "reviewer";
    return workspace
      .provide(
        Effect.gen(function* () {
          registry.writeSubagent(name, [{ version: "1.0.0", body: "Initial reviewer." }]);
          const initial = yield* applyInstall(
            installRequest({
              type: "subagent",
              subject: { kind: "source", source: `@acme/subagents/${name}@^1.0.0` },
            }),
          );
          expect(deriveOperationOutcome(initial), JSON.stringify(initial)).toBe("applied");
          const before = workspace.readFile("axm.json");
          registry.writeSubagent(name, [
            { version: "1.0.0", body: "Initial reviewer." },
            { version: "1.1.0", body: "Compatible reviewer." },
            { version: "2.0.0", body: "Different reviewer." },
          ]);
          const operationResult = expectResolved(yield* typeGroupSubagentUpdate(name));
          expect(deriveOperationOutcome(operationResult), JSON.stringify(operationResult)).toBe(
            "applied",
          );
          expect(workspace.readFile("axm.lock")).toContain('version = "1.1.0"');
          expect(workspace.readFile(`.claude/agents/${name}.md`)).toContain("Compatible reviewer.");
          expect(workspace.readFile("axm.json")).toBe(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
);

// User scope: the refusal must leave both the workspace and the home untouched.
for (const scope of ["user"] as const)
  it.effect(
    `refuses an incompatible native subagent update before mutation in ${scope} scope`,
    () => {
      const { workspace, registry, cleanup } = makeInstallWorld({ scope });
      return workspace
        .provide(
          Effect.gen(function* () {
            registry.writeSubagent("reviewer", [{ version: "1.0.0", body: "Initial reviewer." }]);
            const initial = yield* applyInstall(
              installRequest({
                type: "subagent",
                subject: { kind: "source", source: "@acme/subagents/reviewer@^1.0.0" },
              }),
            );
            expect(deriveOperationOutcome(initial)).toBe("applied");
            registry.writeSubagent("reviewer", [
              { version: "1.0.0", body: "Initial reviewer." },
              {
                version: "1.1.0",
                files: {
                  "subagent.json": JSON.stringify({
                    owner: "@acme",
                    type: "subagent",
                    name: "reviewer",
                    version: "1.1.0",
                    implementations: { codex: { kind: "native", source: "native/review.toml" } },
                  }),
                  "native/review.toml":
                    'name = "reviewer"\ndescription = "Review"\ndeveloper_instructions = "Review evidence"\n',
                },
              },
            ]);
            const before = workspace.snapshot();
            const homeBefore = workspace.homeSnapshot();
            const result = expectResolved(yield* typeGroupSubagentUpdate("reviewer"));
            expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("blocked");
            expect(result.blocking?.causeCode).toBe("conflict");
            expect(workspace.snapshot()).toEqual(before);
            expect(workspace.homeSnapshot()).toEqual(homeBefore);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
    },
    { timeout: 90_000 },
  );

describe("type-group subagent update of a member a direct pin and Packs share", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /**
   * The shared-subagent scenario accepted at 1.0.0, after which the person
   * re-declares the subagent with `pin` as its range or with no range at all,
   * spelled as a bare FQN or qualified by the configured Registry it binds to.
   */
  const acceptedThenRedeclared = (
    pin: string | undefined,
    spelling: DeclarationSpelling = "bare",
  ) =>
    Effect.gen(function* () {
      const created = makeInstallWorld({ settings: sharedSubagentSettings("1.0.0") });
      cleanups.push(created.cleanup);
      publishSharedSubagentScenario(created.registry);
      yield* created.workspace.provide(applySync());
      created.workspace.writeFile(
        "axm.json",
        `${JSON.stringify(
          {
            ...withRegistryAlias(readSettings(created.workspace), created.registry),
            subagents: {
              [SHARED_SUBAGENT.name]: spelled(
                pin === undefined ? SHARED_SUBAGENT.fqn : `${SHARED_SUBAGENT.fqn}@${pin}`,
                spelling,
                created.registry.source.name,
              ),
            },
          },
          null,
          2,
        )}\n`,
      );
      return created.workspace;
    });

  const lockedVersion = (workspace: LifecycleFixture): unknown => {
    const parsed: unknown = Schema.decodeUnknownSync(LockfileSchema)(
      parseLockfileToml(workspace.readFile("axm.lock")).document,
    );
    if (typeof parsed !== "object" || parsed === null || !("subagents" in parsed)) return undefined;
    const locked = parsed.subagents;
    if (typeof locked !== "object" || locked === null) return undefined;
    const entry: unknown = Reflect.get(locked, SHARED_SUBAGENT.name);
    return typeof entry === "object" && entry !== null && "resolved" in entry
      ? entry.resolved
      : undefined;
  };

  it.effect(
    "honors an alias-qualified direct pin and names the Packs that hold back the latest release",
    () =>
      Effect.gen(function* () {
        const workspace = yield* acceptedThenRedeclared(
          SHARED_MEMBER_PIN.inside,
          "alias-qualified",
        );

        const operationResult = expectResolved(
          yield* workspace.provide(typeGroupSubagentUpdate(SHARED_SUBAGENT.name)),
        );

        expect(deriveOperationOutcome(operationResult)).toBe("applied");
        expect(lockedVersion(workspace)).toMatchObject({ version: SHARED_MEMBER_PIN.inside });
        const message = operationResult.units.map((unit) => unit.message ?? "").join("\n");
        for (const pack of SHARED_SUBAGENT_PACKS) {
          expect(message).toContain(
            `${SHARED_SUBAGENT.fqn} held at ${SHARED_MEMBER_PIN.inside} by pack "${pack.fqn}" (${pack.range}), latest is 2.0.0`,
          );
        }
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "a direct pin outside every Pack range changes nothing and names all three contributors",
    () =>
      Effect.gen(function* () {
        const workspace = yield* acceptedThenRedeclared(SHARED_MEMBER_PIN.outside);
        const lockBefore = workspace.readFile("axm.lock");

        const operationResult = expectResolved(
          yield* workspace.provide(typeGroupSubagentUpdate(SHARED_SUBAGENT.name)),
        );

        expect(countUnitStates(operationResult.units).committed).toBe(0);
        const refusal = [
          operationResult.blocking?.detail ?? "",
          ...operationResult.units.map((unit) => unit.message ?? ""),
        ].join(" ");
        expect(refusal).toContain(`settings range=${SHARED_MEMBER_PIN.outside}`);
        for (const pack of SHARED_SUBAGENT_PACKS) {
          expect(refusal).toContain(`${pack.fqn} range=${pack.range}`);
        }
        expect(workspace.readFile("axm.lock")).toBe(lockBefore);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "without a direct range, advances within the Packs' ranges, not to the newest release",
    () =>
      Effect.gen(function* () {
        const workspace = yield* acceptedThenRedeclared(undefined);

        const operationResult = expectResolved(
          yield* workspace.provide(typeGroupSubagentUpdate(SHARED_SUBAGENT.name)),
        );

        expect(deriveOperationOutcome(operationResult)).toBe("applied");
        expect(lockedVersion(workspace)).toMatchObject({ version: "1.2.0" });
      }).pipe(Effect.provide(NodeServices.layer)),
  );
});

/** A declaration that states its source and leaves activation to its default. */
const omittedActivationRows = [
  {
    type: "skill",
    name: REVIEW,
    settingsKey: "skills",
    fqn: FQN,
    publish: (registry: FileRegistry, versions: ReadonlyArray<RegistrySkillVersion>) =>
      registry.writeSkill(REVIEW, versions),
  },
  {
    type: "subagent",
    name: "reviewer",
    settingsKey: "subagents",
    fqn: "@acme/subagents/reviewer",
    publish: (registry: FileRegistry, versions: ReadonlyArray<RegistrySkillVersion>) =>
      registry.writeSubagent("reviewer", versions),
  },
] as const;

it.effect.each(omittedActivationRows)(
  "a type-group $type update advances a declaration that omits its activation",
  ({ type, name, settingsKey, fqn, publish }) => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { [settingsKey]: { [name]: { source: fqn } } },
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          publish(registry, [firstVersion]);
          yield* applySync();
          expect(workspace.readFile("axm.lock")).toContain('version = "1.0.0"');
          publish(registry, [firstVersion, { version: "2.0.0", body: "Second guidance." }]);

          // An omitted `enabled` is an enabled declaration, not a disabled one.
          const operationResult = expectResolved(
            yield* applyUpdate(configuredUpdateRequest({ type, nameFilters: [name] })),
          );

          expect(deriveOperationOutcome(operationResult)).toBe("applied");
          expect(workspace.readFile("axm.lock")).toContain('version = "2.0.0"');
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
);

describe.each(["targeted", "type-group"] as const)(
  "%s update of a desired Registry extension",
  (route) => {
    const cleanups: Array<() => void> = [];
    afterEach(() => {
      for (const cleanup of cleanups.splice(0)) {
        cleanup();
      }
    });

    const world = (): { workspace: LifecycleFixture; registry: FileRegistry } => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      const workspace = makeLifecycleFixture({
        sources: "live",
        settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
      });
      cleanups.push(workspace.cleanup);
      return { workspace, registry };
    };

    /**
     * A workspace holding the accepted first version of a Registry skill,
     * declared through the given locator, and one unrelated local skill, after
     * which the Registry publishes the later versions.
     */
    const acceptedThenPublished = (
      registry: FileRegistry,
      workspace: LifecycleFixture,
      options?: {
        readonly locator?: string;
        readonly later?: ReadonlyArray<RegistrySkillVersion>;
      },
    ) =>
      Effect.gen(function* () {
        registry.writeSkill(REVIEW, [firstVersion]);
        yield* applyInstall(
          installRequest({ subject: { kind: "source", source: options?.locator ?? FQN } }),
        );
        const unrelated = writeLocalSkillPackage(workspace.root, { name: UNRELATED });
        yield* applyInstall(installRequest({ subject: { kind: "source", source: unrelated } }));
        registry.writeSkill(REVIEW, [
          firstVersion,
          ...(options?.later ?? [{ version: "2.0.0", body: "Second guidance." }]),
        ]);
      });

    const update = () =>
      route === "targeted"
        ? applyUpdate(targetedUpdateRequest({ source: FQN }))
        : typeGroupSkillUpdate(REVIEW);

    if (route === "targeted") {
      it.effect(
        "advances the accepted resolution and realized content to a later published version",
        () => {
          const { workspace, registry } = world();
          return workspace
            .provide(
              Effect.gen(function* () {
                yield* acceptedThenPublished(registry, workspace);
                expect(workspace.readFile("axm.lock")).toContain('version = "1.0.0"');

                const operationResult = expectResolved(yield* update());

                expect(workspace.readFile("axm.lock")).toContain('version = "2.0.0"');
                expect(workspace.readFile(`.claude/skills/${REVIEW}/SKILL.md`)).toContain(
                  "Second guidance.",
                );
                expect(deriveOperationOutcome(operationResult)).toBe("applied");
                expect(countUnitStates(operationResult.units)).toMatchObject({
                  committed: 1,
                  failed: 0,
                  blocked: 0,
                });
              }),
            )
            .pipe(Effect.provide(NodeServices.layer));
        },
      );
    }

    if (route === "type-group") {
      it.effect("advances only to the newest version the recorded constraint allows", () => {
        const { workspace, registry } = world();
        return workspace
          .provide(
            Effect.gen(function* () {
              yield* acceptedThenPublished(registry, workspace, {
                locator: `${FQN}@^1.0.0`,
                later: [
                  { version: "1.1.0", body: "Compatible guidance." },
                  { version: "2.0.0", body: "Second guidance." },
                ],
              });

              const operationResult = expectResolved(yield* update());

              expect(workspace.readFile("axm.lock")).toContain('version = "1.1.0"');
              expect(workspace.readFile(`.claude/skills/${REVIEW}/SKILL.md`)).toContain(
                "Compatible guidance.",
              );
              expect(deriveOperationOutcome(operationResult)).toBe("applied");
              expect(countUnitStates(operationResult.units)).toMatchObject({
                committed: 1,
                failed: 0,
                blocked: 0,
              });
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      });
    }

    if (route === "type-group") {
      it.effect("never selects a yanked release, however new", () => {
        const { workspace, registry } = world();
        return workspace
          .provide(
            Effect.gen(function* () {
              yield* acceptedThenPublished(registry, workspace, {
                later: [
                  { version: "1.5.0", body: "Fifth guidance." },
                  {
                    version: "2.0.0",
                    body: "Yanked guidance.",
                    yankedAt: "2026-01-01T00:00:00.000Z",
                  },
                ],
              });

              const operationResult = expectResolved(yield* update());

              expect(deriveOperationOutcome(operationResult)).toBe("applied");
              expect(workspace.readFile("axm.lock")).toContain('version = "1.5.0"');
              expect(workspace.readFile(`.claude/skills/${REVIEW}/SKILL.md`)).toContain(
                "Fifth guidance.",
              );
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      });
    }

    it.effect(
      "holds a release under the minimum age, and takes it only under the one-shot override",
      () => {
        const { workspace, registry } = world();
        return workspace
          .provide(
            Effect.gen(function* () {
              const publishedAt = DateTime.formatIso(yield* DateTime.now);
              yield* acceptedThenPublished(registry, workspace, {
                later: [{ version: "2.0.0", body: "Fresh guidance.", published: publishedAt }],
              });

              const held = expectResolved(yield* update());
              expect(workspace.readFile("axm.lock")).toContain('version = "1.0.0"');
              expect(workspace.readFile("axm.lock")).not.toContain('version = "2.0.0"');
              expect(held.releaseAge?.holdbacks).toEqual([
                expect.objectContaining({ target: FQN, candidateVersion: "2.0.0" }),
              ]);
              expect(held.releaseAge?.bypasses).toEqual([]);

              const taken = expectResolved(
                yield* update().pipe(Effect.provideService(ReleaseAgePosture, "ignore")),
              );
              expect(deriveOperationOutcome(taken)).toBe("applied");
              expect(workspace.readFile("axm.lock")).toContain('version = "2.0.0"');
              expect(releaseAgeAdmissions(taken)).toEqual([
                expect.objectContaining({
                  admission: "admitted",
                  target: FQN,
                  candidateVersion: "2.0.0",
                  bypassCause: "ignore-flag",
                }),
              ]);
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      },
    );

    it.effect("preserves an edited canonical tree when the selected release is unchanged", () => {
      const { workspace, registry } = world();
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* acceptedThenPublished(registry, workspace, { later: [] });
            expect(workspace.readFile(canonicalSkillDocument(registry))).toContain(
              "First guidance.",
            );
            workspace.writeFile(canonicalSkillDocument(registry), "# code-review\n\nTampered.\n");

            const before = workspace.snapshot();
            const operationResult = expectResolved(yield* update());

            expect(deriveOperationOutcome(operationResult)).toBe("no-op");
            expect(operationResult.units).toMatchObject([
              { state: "unchanged", message: "Resolution unchanged" },
            ]);
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });

    it.effect("changes no workspace configuration and no unrelated extension", () => {
      const { workspace, registry } = world();
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* acceptedThenPublished(registry, workspace);
            const settingsBefore = JSON.stringify(readSettings(workspace));
            const unrelatedProjection = workspace.readFile(`.claude/skills/${UNRELATED}/SKILL.md`);
            const unrelatedAccepted = lockSkill(workspace.readFile("axm.lock"), UNRELATED);
            expect(unrelatedAccepted).toBeDefined();

            const recorder = yield* FileSystemRecorder;
            recorder.reset();
            const result = expectResolved(yield* update());
            expect(deriveOperationOutcome(result)).toBe("applied");
            const manifest = nodePath.join(
              workspace.root,
              "agent_extensions/_local/project/vendor",
              UNRELATED,
              "skill.json",
            );
            expect(recorder.calls().length).toBeGreaterThan(0);
            expect(recorder.calls({ path: manifest }).map((call) => call.method)).toEqual([]);

            expect(JSON.stringify(readSettings(workspace))).toBe(settingsBefore);
            expect(workspace.readFile(`.claude/skills/${UNRELATED}/SKILL.md`)).toBe(
              unrelatedProjection,
            );
            expect(lockSkill(workspace.readFile("axm.lock"), UNRELATED)).toEqual(unrelatedAccepted);
            expect(
              workspace.readFile(
                `agent_extensions/_local/project/vendor/${UNRELATED}/src/SKILL.md`,
              ),
            ).toContain(UNRELATED);
          }),
        )
        .pipe(
          Effect.provide(
            Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeServices.layer)),
          ),
        );
    });

    if (route === "targeted") {
      it.effect("repeating an update at the advanced resolution reports a no-op", () => {
        const { workspace, registry } = world();
        return workspace
          .provide(
            Effect.gen(function* () {
              yield* acceptedThenPublished(registry, workspace);
              yield* update();
              const lockfileAfterFirst = workspace.readFile("axm.lock");

              const operationResult = expectResolved(yield* update());

              expect(deriveOperationOutcome(operationResult)).toBe("no-op");
              expect(workspace.readFile("axm.lock")).toBe(lockfileAfterFirst);
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      });
    }
  },
);

describe("type-group update of a skill pinned to a Git tag", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const request = configuredUpdateRequest({ type: "skill", nameFilters: [REVIEW] });

  it.effect("holds the pinned tag unchanged and reports the newer tag", () =>
    Effect.gen(function* () {
      const remote = yield* makeGitSkillRepository({ name: REVIEW });
      cleanups.push(remote.cleanup);
      remote.tag("v1.0.0");
      const workspace = makeLifecycleFixture({
        sources: "live",
        settings: { owner: "@acme", agents: ["claude-code"] },
      });
      cleanups.push(workspace.cleanup);

      yield* workspace.provide(
        applyInstall(
          installRequest({ subject: { kind: "source", source: `${remote.url}#v1.0.0` } }),
        ),
      );
      const lockBefore = workspace.readFile("axm.lock");
      expect(lockBefore).toContain(remote.acceptedCommit);
      remote.advance();
      remote.tag("v2.0.0");

      const preview = expectResolved(yield* workspace.provide(previewUpdate(request)));
      const operationResult = expectResolved(yield* workspace.provide(applyUpdate(request)));

      expect(deriveOperationOutcome(operationResult)).toBe("no-op");
      const message = `${REVIEW} is pinned to Git tag v1.0.0; newer tag v2.0.0 is available`;
      expect(preview.units).toMatchObject([{ proposal: "unchanged", message }]);
      expect(operationResult.units).toMatchObject([{ state: "unchanged", message }]);
      expect(workspace.readFile("axm.lock")).toBe(lockBefore);
      expect(workspace.readFile(`.claude/skills/${REVIEW}/SKILL.md`)).not.toContain(
        "New guidance.",
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe("update of a skill that follows a Git branch", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** A root update, with the names of the sources it acquired. */
  const acquiringUpdate = () =>
    Effect.gen(function* () {
      const sources = yield* PlanSources;
      const providers = yield* SourceHostProviders;
      const acquired: Array<string> = [];
      let discoveries = 0;
      const operationResult = expectResolved(
        yield* applyUpdate(configuredUpdateRequest({})).pipe(
          Effect.provideService(SourceHostProviders, {
            ...providers,
            find: (...args) =>
              Effect.suspend(() => {
                discoveries++;
                return providers.find(...args);
              }),
          }),
          Effect.provideService(PlanSources, {
            ...sources,
            acquire: (ref) =>
              Effect.suspend(() => {
                acquired.push(extensionRefName(ref));
                return sources.acquire(ref);
              }),
          }),
        ),
      );
      return { operationResult, acquired, discoveries };
    });

  const installedFromBranch = (selector = "") =>
    Effect.gen(function* () {
      const remote = yield* makeGitSkillRepository({ name: REVIEW });
      cleanups.push(remote.cleanup);
      const workspace = makeLifecycleFixture({
        sources: "live",
        settings: { owner: "@acme", agents: ["claude-code"] },
      });
      cleanups.push(workspace.cleanup);
      yield* workspace.provide(
        applyInstall(
          installRequest({ subject: { kind: "source", source: remote.url + selector } }),
        ),
      );
      expect(workspace.readFile("axm.lock")).toContain(remote.acceptedCommit);
      return { remote, workspace };
    });

  it.effect.each(["", "#main"])(
    "does no discovery or acquisition for the current selector %s",
    (selector) =>
      Effect.gen(function* () {
        const { workspace } = yield* installedFromBranch(selector);
        const lockBefore = workspace.readFile("axm.lock");
        const projection = workspace.readFile(`.claude/skills/${REVIEW}/SKILL.md`);

        const { operationResult, acquired, discoveries } =
          yield* workspace.provide(acquiringUpdate());

        expect(deriveOperationOutcome(operationResult)).toBe("no-op");
        expect(discoveries).toBe(0);
        expect(acquired).toEqual([]);
        expect(workspace.readFile("axm.lock")).toBe(lockBefore);
        expect(workspace.readFile(`.claude/skills/${REVIEW}/SKILL.md`)).toBe(projection);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("checks a newly declared subdirectory even at the accepted commit", () =>
    Effect.gen(function* () {
      const { remote, workspace } = yield* installedFromBranch("#main");
      const lock = workspace.readFile("axm.lock");
      const settings = readSettings(workspace);
      workspace.writeFile(
        "axm.json",
        JSON.stringify({
          ...settings,
          skills: {
            [REVIEW]: { source: remote.url + "#axm:path=unused&ref=main" },
          },
        }),
      );
      const { operationResult, discoveries, acquired } =
        yield* workspace.provide(acquiringUpdate());
      expect(deriveOperationOutcome(operationResult)).toBe("failed");
      expect(discoveries).toBe(1);
      expect(acquired).toEqual([]);
      expect(workspace.readFile("axm.lock")).toBe(lock);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("advances to the commit the branch moved to", () =>
    Effect.gen(function* () {
      const { remote, workspace } = yield* installedFromBranch();
      remote.advance();

      // A Git source has no release version, so its row names the commits.
      const preview = expectResolved(
        yield* workspace.provide(previewUpdate(configuredUpdateRequest({}))),
      );
      const advancing = preview.units.find((unit) => unit.proposal === "updated");
      expect(advancing?.artifact?.previousVersion).toBe(remote.acceptedCommit.slice(0, 7));
      expect(advancing?.artifact?.version).toMatch(/^[0-9a-f]{7}$/u);
      expect(advancing?.artifact?.version).not.toBe(advancing?.artifact?.previousVersion);

      const { operationResult, acquired, discoveries } =
        yield* workspace.provide(acquiringUpdate());

      expect(deriveOperationOutcome(operationResult)).toBe("applied");
      expect(discoveries).toBe(1);
      expect(acquired).toEqual([REVIEW]);
      expect(workspace.readFile("axm.lock")).not.toContain(remote.acceptedCommit);
      expect(workspace.readFile(`.claude/skills/${REVIEW}/SKILL.md`)).toContain("New guidance.");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe.each(["configured", "targeted", "type-group"] as const)(
  "%s update of a member a direct pin and Packs share",
  (route) => {
    const cleanups: Array<() => void> = [];
    afterEach(() => {
      for (const cleanup of cleanups.splice(0)) {
        cleanup();
      }
    });

    /**
     * The shared-member scenario accepted at 1.0.0, after which the person
     * re-pins the direct declaration, spelled as a bare FQN, qualified by the
     * configured Registry it binds to, or qualified by another alias of that
     * Registry's endpoint. Every spelling names one binding.
     */
    const acceptedThenRepinned = (pin: string, spelling: DeclarationSpelling = "bare") =>
      Effect.gen(function* () {
        const created = makeInstallWorld({ settings: sharedMemberSettings("1.0.0") });
        cleanups.push(created.cleanup);
        publishSharedMemberScenario(created.registry);
        yield* created.workspace.provide(applySync());
        created.workspace.writeFile(
          "axm.json",
          `${JSON.stringify(
            {
              ...withRegistryAlias(readSettings(created.workspace), created.registry),
              skills: {
                [SHARED_MEMBER.name]: spelled(
                  `${SHARED_MEMBER.fqn}@${pin}`,
                  spelling,
                  created.registry.source.name,
                ),
              },
            },
            null,
            2,
          )}\n`,
        );
        return created.workspace;
      });

    const update = () => {
      switch (route) {
        case "configured":
          return applyUpdate(configuredUpdateRequest({}));
        case "targeted":
          return applyUpdate(targetedUpdateRequest({ source: SHARED_MEMBER.fqn }));
        case "type-group":
          return typeGroupSkillUpdate(SHARED_MEMBER.name);
      }
    };

    // The targeted route matches its request against every spelling; each
    // configured sweep carries one qualified spelling.
    const routeSpellings: Record<typeof route, ReadonlyArray<DeclarationSpelling>> = {
      targeted: DECLARATION_SPELLINGS,
      configured: ["alias-qualified"],
      "type-group": ["registry-qualified"],
    };

    it.effect.each(routeSpellings[route])(
      "advances a %s direct pin to the pin, not the newest version every Pack admits",
      (spelling) =>
        Effect.gen(function* () {
          const workspace = yield* acceptedThenRepinned(SHARED_MEMBER_PIN.inside, spelling);
          const settingsBefore = workspace.readFile("axm.json");

          const operationResult = expectResolved(yield* workspace.provide(update()));

          expect(deriveOperationOutcome(operationResult)).toBe("applied");
          expect(lockSkill(workspace.readFile("axm.lock"), SHARED_MEMBER.name)).toMatchObject({
            resolved: { version: SHARED_MEMBER_PIN.inside },
          });
          expect(workspace.readFile(`.claude/skills/${SHARED_MEMBER.name}/SKILL.md`)).toContain(
            sharedMemberBody(SHARED_MEMBER_PIN.inside),
          );
          expect(workspace.readFile("axm.json")).toBe(settingsBefore);
        }).pipe(Effect.provide(NodeServices.layer)),
    );

    if (route === "targeted") {
      it.effect(
        "a direct pin moved to a different Registry after planning commits nothing and is reported stale",
        () =>
          Effect.gen(function* () {
            const workspace = yield* acceptedThenRepinned(SHARED_MEMBER_PIN.inside);
            const mirror = makeFileRegistry();
            cleanups.push(mirror.cleanup);
            const settings = readSettings(workspace);
            const configuredSources = Array.isArray(settings["sources"]) ? settings["sources"] : [];
            const writeSettings = (declared: string) =>
              workspace.writeFile(
                "axm.json",
                `${JSON.stringify(
                  {
                    ...settings,
                    sources: [...configuredSources, { ...mirror.source, name: "mirror" }],
                    skills: { [SHARED_MEMBER.name]: declared },
                  },
                  null,
                  2,
                )}\n`,
              );
            const pinned = `${SHARED_MEMBER.fqn}@${SHARED_MEMBER_PIN.inside}`;
            writeSettings(pinned);
            const lockBefore = workspace.readFile("axm.lock");

            const operationResult = yield* workspace.provide(
              Effect.gen(function* () {
                const candidate = yield* UpdateExtensions.prepare(
                  targetedUpdateRequest({ source: SHARED_MEMBER.fqn }),
                );
                if (candidate.outcome === "nothing-configured") {
                  throw new Error("Expected a planned targeted update");
                }
                // The same FQN, now bound to another configured Registry.
                writeSettings(`mirror:${pinned}`);
                return yield* UpdateExtensions.previewOrApply(
                  candidate,
                  preapprovedPlanExecution,
                ).pipe(Effect.map((result) => result.operationResult));
              }),
            );

            expect(countUnitStates(operationResult.units).committed).toBe(0);
            expect(operationResult.blocking?.class).toBe("stale-candidate");
            expect(workspace.readFile("axm.lock")).toBe(lockBefore);
          }).pipe(Effect.provide(NodeServices.layer)),
      );
    }

    if (route === "targeted") {
      it.effect(
        "an alias re-pointed at another Registry after planning commits nothing and is reported stale",
        () =>
          Effect.gen(function* () {
            const workspace = yield* acceptedThenRepinned(
              SHARED_MEMBER_PIN.inside,
              "alias-qualified",
            );
            const mirror = makeFileRegistry();
            cleanups.push(mirror.cleanup);
            const settings = readSettings(workspace);
            const lockBefore = workspace.readFile("axm.lock");

            const operationResult = yield* workspace.provide(
              Effect.gen(function* () {
                const candidate = yield* UpdateExtensions.prepare(
                  targetedUpdateRequest({ source: SHARED_MEMBER.fqn }),
                );
                if (candidate.outcome === "nothing-configured") {
                  throw new Error("Expected a planned targeted update");
                }
                // The declaration's spelling is unchanged; its alias now names another endpoint.
                workspace.writeFile(
                  "axm.json",
                  `${JSON.stringify(
                    {
                      ...settings,
                      sources: (Array.isArray(settings["sources"]) ? settings["sources"] : []).map(
                        (source: unknown) =>
                          typeof source === "object" &&
                          source !== null &&
                          "name" in source &&
                          source.name === ALIAS
                            ? { ...source, location: mirror.url }
                            : source,
                      ),
                    },
                    null,
                    2,
                  )}\n`,
                );
                return yield* UpdateExtensions.previewOrApply(
                  candidate,
                  preapprovedPlanExecution,
                ).pipe(Effect.map((result) => result.operationResult));
              }),
            );

            expect(countUnitStates(operationResult.units).committed).toBe(0);
            expect(operationResult.blocking?.class).toBe("stale-candidate");
            expect(workspace.readFile("axm.lock")).toBe(lockBefore);
          }).pipe(Effect.provide(NodeServices.layer)),
      );
    }

    // The subagent type-group example above covers the narrowed sweep.
    if (route !== "type-group") {
      it.effect(
        "a direct pin outside every Pack range changes nothing and names all three contributors",
        () =>
          Effect.gen(function* () {
            const workspace = yield* acceptedThenRepinned(SHARED_MEMBER_PIN.outside);
            const before = workspace.snapshot();

            const refusal = yield* workspace.provide(
              update().pipe(
                Effect.map((outcome) => {
                  const operationResult = expectResolved(outcome);
                  expect(countUnitStates(operationResult.units).committed).toBe(0);
                  return [
                    operationResult.blocking?.detail ?? "",
                    ...operationResult.units.map((unit) => unit.message ?? ""),
                  ].join(" ");
                }),
                Effect.catchTag("OperationRefused", (failure) =>
                  Effect.succeed(failure.detail ?? ""),
                ),
              ),
            );

            expect(refusal).toContain(`settings range=${SHARED_MEMBER_PIN.outside}`);
            for (const pack of SHARED_MEMBER_PACKS) {
              expect(refusal).toContain(`${pack.fqn} range=${pack.range}`);
            }
            expect(workspace.snapshot()).toEqual(before);
          }).pipe(Effect.provide(NodeServices.layer)),
      );
    }
  },
);

describe("an accepted prerelease an unconstrained declaration does not admit", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const PRERELEASE = "2.0.0-beta.1";
  const prerelease: RegistrySkillVersion = { version: PRERELEASE, body: "Beta guidance." };

  const world = () => {
    const registry = makeFileRegistry();
    cleanups.push(registry.cleanup);
    const workspace = makeLifecycleFixture({
      sources: "live",
      settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
    });
    cleanups.push(workspace.cleanup);
    return { workspace, registry };
  };

  /**
   * Accept the prerelease through an exact pin, then drop the pin so the
   * declaration admits what `*` admits, and publish the later releases.
   */
  const acceptThenUnpin = (
    workspace: LifecycleFixture,
    registry: FileRegistry,
    later: ReadonlyArray<RegistrySkillVersion>,
  ) =>
    Effect.gen(function* () {
      registry.writeSkill(REVIEW, [prerelease]);
      yield* applyInstall(
        installRequest({ subject: { kind: "source", source: `${FQN}@${PRERELEASE}` } }),
      );
      workspace.writeFile(
        "axm.json",
        `${JSON.stringify({ ...readSettings(workspace), skills: { [REVIEW]: `test:${FQN}` } }, null, 2)}\n`,
      );
      registry.writeSkill(REVIEW, [prerelease, ...later]);
    });

  it.effect(
    "blocks sync and restore without mutation until an explicit update downgrades it",
    () => {
      const { workspace, registry } = world();
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* acceptThenUnpin(workspace, registry, [
              { version: "1.9.0", body: "Stable guidance." },
            ]);
            const settings = workspace.readFile("axm.json");
            const before = workspace.snapshot();

            const refusal = yield* applySync().pipe(Effect.flip);
            if (!(refusal instanceof OperationRefused)) throw refusal;
            expect(refusal.category).toBe("conflict");
            expect(refusal.detail).toContain(`constraints=*; accepted version=${PRERELEASE}`);
            expect(refusal.detail).toContain("reason=accepted-resolution-incompatible");
            const restore = yield* applyUpdate(
              targetedUpdateRequest({ source: FQN, reinstall: true }),
            ).pipe(Effect.flip);
            expect(restore).toMatchObject({ category: "conflict" });
            expect(workspace.snapshot()).toEqual(before);

            const updated = expectResolved(
              yield* applyUpdate(targetedUpdateRequest({ source: FQN })),
            );
            expect(deriveOperationOutcome(updated)).toBe("applied");
            // The explicit update reports the move below the accepted prerelease.
            expect(updated.units[0]?.artifact?.members).toEqual([
              expect.objectContaining({
                artifact: expect.objectContaining({
                  version: "1.9.0",
                  previousVersion: PRERELEASE,
                }),
              }),
            ]);
            expect(lockSkill(workspace.readFile("axm.lock"), REVIEW)).toMatchObject({
              resolved: { version: "1.9.0" },
            });
            expect(workspace.readFile("axm.json")).toBe(settings);
            expect((yield* applySync())._tag).toBe("AlreadyReconciled");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("reports no satisfying version and changes nothing when only prereleases exist", () => {
    const { workspace, registry } = world();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* acceptThenUnpin(workspace, registry, []);
          const before = workspace.snapshot();

          const refusal = yield* applyUpdate(targetedUpdateRequest({ source: FQN })).pipe(
            Effect.flip,
          );

          expect(refusal).toMatchObject({ category: "conflict", title: "No compatible version" });
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("reports the stable release as held and changes nothing while it is under age", () => {
    const { workspace, registry } = world();
    return workspace
      .provide(
        Effect.gen(function* () {
          const published = DateTime.formatIso(yield* DateTime.now);
          yield* acceptThenUnpin(workspace, registry, [
            { version: "1.9.0", body: "Stable guidance.", published },
          ]);
          const before = workspace.snapshot();

          const held = expectResolved(yield* applyUpdate(targetedUpdateRequest({ source: FQN })));

          expect(held.blocking?.reference).toBe("release-age-held");
          expect(held.releaseAge?.holdbacks).toEqual([
            expect.objectContaining({ target: FQN, candidateVersion: "1.9.0" }),
          ]);
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
