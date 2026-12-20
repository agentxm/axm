import { NativePlatformTest } from "../../locations/testing.js";
/**
 * Requirement: source-resolution/minimum-release-age-withholds-unaged-releases.
 *
 * Bound where the policy is decided: the evaluation the workspace's settings
 * and the command's posture produce, and the named-Registry decision that
 * evaluation drives. The withheld and excepted candidates are observed on the
 * typed evidence the resolution carries, not on a rendered document.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";

import * as ConfigProvider from "effect/ConfigProvider";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as TestClock from "effect/testing/TestClock";
import { prepareWorkspaceRead } from "../../workspace-state/index.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import type {
  ExtensionIndex,
  VersionEntry,
} from "@agentxm/registry-protocol/unstable/registry/schema";
import { intersectVersionConstraints } from "@agentxm/extension-model/unstable/version-constraints";
import {
  WorkspaceStateTest,
  exactVersion,
  extensionName,
  handle,
} from "../../workspace-state/testing.js";

import { defineSpecification } from "@agentxm/specification-metadata";

import {
  makeConfiguredReleaseAgeEvaluation,
  makeConfiguredReleaseAgePolicy,
} from "../configured-entry-resolution.js";
import { assessNamedRegistryVersions } from "../named-registry-resolution.js";
import { ReleaseAgePosture, type ReleaseAgePostureValue } from "../release-age-posture.js";

export const specification = defineSpecification({
  requirement: "source-resolution/minimum-release-age-withholds-unaged-releases",
  title: "Resolution withholds a release that has not aged, unless it has an exception",
  statement:
    "All release-age evaluations in one prepared candidate, including its child plans, shall use one cutoff. A previously accepted release admitted by the request may remain selected while it ages under the same publisher binding and shall never be reported as its own holdback. A Registry Pack exclusion applies to the members resolved through that Pack. A resolution shall never let an exception or a previously accepted version admit a release that its version request — `*` when absent — would not select, when it selects a release without an explicit version request it shall withhold a candidate that has not reached the configured minimum release age unless that candidate's identity matches a declared exception, and every withheld and every excepted candidate shall be reported with its eligibility time and, when excepted, its exception cause and scope.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "trustworthy-distribution"],
  boundaryRationale:
    "Production release-age configuration reads real project and user settings through native workspace services; candidate time and Registry responses remain controlled.",
  boundary: "platform",
  methods: ["decision-table", "example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [
    "A held release is refused before anything is written: cli/mutations-are-closure-atomic owns that a refused closure leaves the workspace unchanged, and cli/withheld-releases-name-recovery-from-the-emitting-command owns the wording and recovery routes the refusal names.",
  ],
  openQuestions: [],
});

const OWNER = "@acme";
const SKILL = "fresh";
const FQN = `${OWNER}/skills/${SKILL}`;
const DEFAULT_WINDOW_SECONDS = 86_400;

interface Scenario {
  /** Project `axm.json` release-age keys. */
  readonly settings?: {
    readonly minimumReleaseAge?: string;
    readonly minimumReleaseAgeExclude?: ReadonlyArray<string>;
  };
  /** User-scope `axm.json` keys, when the case is about scope precedence. */
  readonly userSettings?: { readonly minimumReleaseAgeExclude?: ReadonlyArray<string> };
  readonly posture?: ReleaseAgePostureValue;
}

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/**
 * A real project workspace with a hermetic user home, so project-over-user
 * precedence is read the way the product reads it rather than stated by the
 * fixture.
 */
const evaluationWorkspace = (scenario: Scenario = {}) => {
  const root = fs.realpathSync(fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-release-age-")));
  const home = fs.realpathSync(fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-release-age-home-")));
  cleanups.push(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(home, { recursive: true, force: true });
  });
  fs.mkdirSync(nodePath.join(root, ".axm"), { recursive: true });
  fs.mkdirSync(nodePath.join(home, ".axm", "workspace"), { recursive: true });
  fs.writeFileSync(
    nodePath.join(root, "axm.json"),
    `${JSON.stringify({ agents: ["claude-code"], owner: OWNER, ...scenario.settings }, null, 2)}\n`,
  );
  if (scenario.userSettings !== undefined) {
    fs.writeFileSync(
      nodePath.join(home, ".axm", "workspace", "axm.json"),
      `${JSON.stringify({ agents: ["claude-code"], ...scenario.userSettings }, null, 2)}\n`,
    );
  }

  return Layer.provideMerge(
    Layer.merge(
      WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }),
      Layer.succeed(ReleaseAgePosture, scenario.posture ?? "enforce"),
    ),
    Layer.merge(
      Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest),
      ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
    ),
  );
};

const evaluationFor = (scenario: Scenario = {}) =>
  makeConfiguredReleaseAgeEvaluation().pipe(Effect.provide(evaluationWorkspace(scenario)));

it.effect("nested plans share the cutoff until preparation ends", () =>
  Effect.gen(function* () {
    const cutoff = yield* prepareWorkspaceRead(
      Effect.gen(function* () {
        const policy = yield* makeConfiguredReleaseAgePolicy();
        yield* TestClock.adjust("1 hour");
        const child = yield* prepareWorkspaceRead(
          makeConfiguredReleaseAgeEvaluation(),
          "observations",
        );
        expect(child.evaluatedAt).toEqual(policy.evaluatedAt);
        expect((yield* policy.read).evaluatedAt).toEqual(policy.evaluatedAt);
        return policy.evaluatedAt;
      }),
      "observations",
    );
    const next = yield* prepareWorkspaceRead(makeConfiguredReleaseAgeEvaluation(), "observations");
    expect(next.evaluatedAt).toEqual(DateTime.addDuration(cutoff, Duration.hours(1)));
  }).pipe(Effect.provide(evaluationWorkspace())),
);

/** One published release of the configured skill, published at the stated instant. */
const indexPublished = (published: DateTime.Utc): ExtensionIndex => ({
  owner: handle(OWNER),
  type: "skill",
  name: extensionName(SKILL),
  publisherBindingId: "hbnd_acme",
  archival: null,
  deprecation: null,
  versions: [
    {
      version: exactVersion("1.0.0"),
      published,
      integrity: "sha512-0000",
    },
  ],
});

/**
 * Ages are stated against the instant the evaluation itself reads, so a case
 * says "published now" or "published three days ago" and means it whatever
 * clock the run uses.
 */
const justPublished = (evaluatedAt: DateTime.Utc) => indexPublished(evaluatedAt);
const publishedDaysAgo = (days: number) => (evaluatedAt: DateTime.Utc) =>
  indexPublished(DateTime.subtractDuration(evaluatedAt, Duration.days(days)));

/** The decision a configured entry makes: no explicit version was requested. */
const decide = (
  publishedAt: (evaluatedAt: DateTime.Utc) => ExtensionIndex,
  scenario: Scenario = {},
) =>
  Effect.gen(function* () {
    const releaseAgeEvaluation = yield* evaluationFor(scenario);
    return {
      releaseAgeEvaluation,
      decision: assessNamedRegistryVersions(publishedAt(releaseAgeEvaluation.evaluatedAt), {
        name: SKILL,
        type: "skill",
        owner: handle(OWNER),
        versionRange: Option.none(),
        releaseAgeEvaluation,
      }).decision,
    };
  });

/** One release of the configured skill, aged relative to the evaluation. */
interface Release {
  readonly version: string;
  /** Days before the evaluation; zero is just published and under age. */
  readonly ageDays: number;
  readonly yanked?: boolean;
}

/** The index the given releases form at one evaluation instant. */
const indexOf =
  (releases: ReadonlyArray<Release>) =>
  (evaluatedAt: DateTime.Utc): ExtensionIndex => ({
    ...indexPublished(evaluatedAt),
    versions: releases.map((release): VersionEntry => ({
      version: exactVersion(release.version),
      published: DateTime.subtractDuration(evaluatedAt, Duration.days(release.ageDays)),
      integrity: "sha512-0000",
      ...(release.yanked === true ? { yankedAt: evaluatedAt } : {}),
    })),
  });

/** The decision for an explicit request, with the version the workspace accepted. */
const decideRequest = (args: {
  readonly releases: ReadonlyArray<Release>;
  readonly request?: string;
  readonly accepted?: string;
  readonly scenario?: Scenario;
}) =>
  Effect.gen(function* () {
    const releaseAgeEvaluation = yield* evaluationFor(args.scenario);
    return assessNamedRegistryVersions(indexOf(args.releases)(releaseAgeEvaluation.evaluatedAt), {
      name: SKILL,
      type: "skill",
      owner: handle(OWNER),
      versionRange: Option.fromUndefinedOr(args.request),
      releaseAgeEvaluation,
      ...(args.accepted === undefined
        ? {}
        : { accepted: { version: args.accepted, publisherBindingId: "hbnd_acme" } }),
    }).decision;
  });

/** A stable release and a newer prerelease, both aged. */
const PRERELEASE_LED: ReadonlyArray<Release> = [
  { version: "1.9.0", ageDays: 3 },
  { version: "2.0.0-beta.1", ageDays: 3 },
];

/**
 * Each row states one exception input and the cause and scope the excepted
 * candidate is reported with. The precedence the table encodes is: a declared
 * exclusion outranks the one-shot posture, and both outrank the hold.
 */
interface ExceptionRow {
  readonly exception: string;
  readonly scenario: Scenario;
  readonly bypassCause: string;
  readonly exceptionScope?: string;
}

const exceptionRows: ReadonlyArray<ExceptionRow> = [
  {
    exception: "an exact project exclusion",
    scenario: { settings: { minimumReleaseAgeExclude: [FQN] } },
    bypassCause: "exclude",
    exceptionScope: "project",
  },
  {
    exception: "an owner/type project exclusion pattern",
    scenario: { settings: { minimumReleaseAgeExclude: [`${OWNER}/skills/*`] } },
    bypassCause: "exclude",
    exceptionScope: "project",
  },
  {
    exception: "an owner project exclusion pattern",
    scenario: { settings: { minimumReleaseAgeExclude: [`${OWNER}/*`] } },
    bypassCause: "exclude",
    exceptionScope: "project",
  },
  {
    exception: "a user exclusion the project does not override",
    scenario: { userSettings: { minimumReleaseAgeExclude: [FQN] } },
    bypassCause: "exclude",
    exceptionScope: "user",
  },
  {
    exception: "the one-shot override",
    scenario: { posture: "ignore" },
    bypassCause: "ignore-flag",
  },
  {
    exception: "an exclusion outranking the one-shot override",
    scenario: { settings: { minimumReleaseAgeExclude: [FQN] }, posture: "ignore" },
    bypassCause: "exclude",
    exceptionScope: "project",
  },
];

describe("Minimum release age", () => {
  it.effect("withholds a candidate that has not reached the configured age", () =>
    Effect.gen(function* () {
      const { decision } = yield* decide(justPublished);

      expect(decision.kind).toBe("policy_held");
      if (decision.kind !== "policy_held") return;
      expect(decision.candidate.version).toBe("1.0.0");
      expect(decision.candidate.minimumReleaseAgeSeconds).toBe(DEFAULT_WINDOW_SECONDS);
      expect(Date.parse(decision.candidate.eligibleAt)).toBe(
        Date.parse(decision.candidate.publishedAt) + DEFAULT_WINDOW_SECONDS * 1_000,
      );
    }),
  );

  it.effect("selects a candidate that has reached the configured age", () =>
    Effect.gen(function* () {
      const { decision } = yield* decide(publishedDaysAgo(3));

      expect(decision).toEqual({ kind: "selected", version: "1.0.0", newestVisible: "1.0.0" });
    }),
  );

  it.effect("a retained release is never reported as its own holdback", () =>
    Effect.gen(function* () {
      const decision = yield* decideRequest({
        releases: [{ version: "1.0.0", ageDays: 0 }],
        accepted: "1.0.0",
      });
      expect(decision).toEqual({ kind: "selected", version: "1.0.0", newestVisible: "1.0.0" });
    }),
  );

  it.effect("takes an unaged candidate the configured age itself does not hold", () =>
    Effect.gen(function* () {
      const { decision } = yield* decide(justPublished, {
        settings: { minimumReleaseAge: "0s" },
      });

      expect(decision).toEqual({ kind: "selected", version: "1.0.0", newestVisible: "1.0.0" });
    }),
  );

  it.effect.each(exceptionRows)(
    "takes an unaged candidate excepted by $exception",
    ({ scenario, bypassCause, exceptionScope }) =>
      Effect.gen(function* () {
        const { decision } = yield* decide(justPublished, scenario);

        expect(decision.kind).toBe("excepted");
        if (decision.kind !== "excepted") return;
        expect(decision.version).toBe("1.0.0");
        expect(decision.bypassed.version).toBe("1.0.0");
        expect(decision.exception).toEqual({
          bypassCause,
          ...(exceptionScope === undefined ? {} : { exceptionScope }),
        });
      }),
  );

  it.effect("reports the eligibility time of every excepted candidate", () =>
    Effect.gen(function* () {
      const { decision, releaseAgeEvaluation } = yield* decide(justPublished, {
        posture: "ignore",
      });

      expect(decision.kind).toBe("excepted");
      if (decision.kind !== "excepted") return;
      expect(decision.bypassed.minimumReleaseAgeSeconds).toBe(DEFAULT_WINDOW_SECONDS);
      expect(Date.parse(decision.bypassed.eligibleAt)).toBe(
        Date.parse(decision.bypassed.publishedAt) + DEFAULT_WINDOW_SECONDS * 1_000,
      );
      // The evaluation the whole operation is reported against.
      expect(DateTime.formatIso(releaseAgeEvaluation.evaluatedAt)).toMatch(/^\d{4}-\d{2}-\d{2}T/u);
    }),
  );

  it.effect("lets an explicit empty project exclusion list override a user list", () =>
    Effect.gen(function* () {
      const { decision } = yield* decide(justPublished, {
        settings: { minimumReleaseAgeExclude: [] },
        userSettings: { minimumReleaseAgeExclude: [FQN] },
      });

      expect(decision.kind).toBe("policy_held");
    }),
  );

  it.effect("refuses a configured window it cannot read rather than withholding nothing", () =>
    Effect.gen(function* () {
      // The setting's grammar admits the value, but no duration can hold it.
      const failure = yield* evaluationFor({
        settings: { minimumReleaseAge: "99999999999999999999d" },
      }).pipe(Effect.flip);

      expect(failure).toMatchObject({
        _tag: "ExtensionResolutionFailed",
        category: "validation",
        detail: 'Invalid minimumReleaseAge "99999999999999999999d"',
      });
    }),
  );

  it.effect("grants no exception to an identity no declared pattern matches", () =>
    Effect.gen(function* () {
      const { decision } = yield* decide(justPublished, {
        settings: { minimumReleaseAgeExclude: ["@other/*", `${OWNER}/rules/*`] },
      });

      expect(decision.kind).toBe("policy_held");
    }),
  );

  it.effect.each([{ spelling: "absent" }, { spelling: "*" }])(
    "keeps no accepted prerelease as a floor under an $spelling request",
    ({ spelling }) =>
      Effect.gen(function* () {
        const decision = yield* decideRequest({
          releases: PRERELEASE_LED,
          ...(spelling === "absent" ? {} : { request: spelling }),
          accepted: "2.0.0-beta.1",
        });

        expect(decision).toMatchObject({ kind: "selected", version: "1.9.0" });
      }),
  );

  it.effect("keeps an accepted prerelease only under a range that names its tuple", () =>
    Effect.gen(function* () {
      const decision = yield* decideRequest({
        releases: PRERELEASE_LED,
        request: ">=2.0.0-0",
        accepted: "2.0.0-beta.1",
      });

      expect(decision).toMatchObject({ kind: "selected", version: "2.0.0-beta.1" });
    }),
  );

  it.effect("finds no candidate when only prereleases are published and none is requested", () =>
    Effect.gen(function* () {
      const decision = yield* decideRequest({
        releases: [{ version: "2.0.0-beta.1", ageDays: 3 }],
        accepted: "2.0.0-beta.1",
      });

      expect(decision).toEqual({ kind: "version_unsatisfied", requestedRange: "*" });
    }),
  );

  it.effect("keeps no yanked accepted version as a floor under a range", () =>
    Effect.gen(function* () {
      const releases: ReadonlyArray<Release> = [
        { version: "1.2.0", ageDays: 3 },
        { version: "1.3.0", ageDays: 3, yanked: true },
        { version: "1.4.0", ageDays: 0 },
      ];

      const ranged = yield* decideRequest({ releases, request: "^1.0.0", accepted: "1.3.0" });
      const exact = yield* decideRequest({ releases, request: "1.3.0", accepted: "1.3.0" });

      expect(ranged).toMatchObject({
        kind: "selected",
        version: "1.2.0",
        newerHeld: expect.objectContaining({ version: "1.4.0" }),
      });
      // An exact request still names the yanked release it accepted.
      expect(exact).toMatchObject({ kind: "selected", version: "1.3.0" });
    }),
  );

  it.effect("lets no exception admit a release outside the request", () =>
    Effect.gen(function* () {
      const releases: ReadonlyArray<Release> = [
        { version: "1.0.0", ageDays: 3 },
        { version: "2.0.0", ageDays: 0 },
        { version: "2.1.0-beta.1", ageDays: 0 },
      ];
      const scenario: Scenario = { posture: "ignore" };

      const ranged = yield* decideRequest({ releases, request: "^1.0.0", scenario });
      const unconstrained = yield* decideRequest({ releases, scenario });

      expect(ranged).toMatchObject({ kind: "selected", version: "1.0.0" });
      expect(unconstrained).toMatchObject({ kind: "excepted", version: "2.0.0" });
    }),
  );

  it.effect("keeps no accepted version outside the intersection of contributing ranges", () =>
    Effect.gen(function* () {
      const request = intersectVersionConstraints(["^1.0.0", ">=1.2.0"]);
      if (request === undefined) throw new Error("Expected a satisfiable intersection");
      const releases: ReadonlyArray<Release> = [
        { version: "1.1.0", ageDays: 3 },
        { version: "1.2.0", ageDays: 0 },
      ];

      const decision = yield* decideRequest({ releases, request, accepted: "1.1.0" });

      expect(decision).toMatchObject({
        kind: "policy_held",
        candidate: expect.objectContaining({ version: "1.2.0" }),
      });
    }),
  );
});
