import { describe, expect, it } from "vitest";
import * as Option from "effect/Option";

import {
  makeOperationResult,
  makeInterruptionResult,
  materializationTransitionLabel,
  operationPresentation,
  type JobStepArtifact,
  type MaterializationTransition,
  type OperationResult,
  type UnitResult,
} from "@agentxm/workspace-kernel/operations";

import { defineSpecification } from "@agentxm/specification-metadata";

import { operationDoc } from "./operation-view.js";
import { paintText } from "./screen/paint-text.js";
import type { PaintWidth } from "./screen/paint-text.js";
import { partialUpdate } from "./test-support/gallery/samples/operation-stress.js";

export const specification = defineSpecification({
  requirement: "cli/unsettled-units-state-their-reason",
  title: "A unit that did not settle as planned says why, and what it was left in",
  statement:
    "At every supported width, including unbounded streams, and at quiet, normal and verbose detail, human output shall name each unsettled unit beside its full reason or an explicit statement that no reason was supplied, omit the machine category code, describe shared reasons and dispositions once where applicable, distinguish retained, restored, unverified and incomplete work, identify sync sources, versions and downgrade risk separately from extension names, and identify unattempted work by name with its reason except where another reason already explains the stop at quiet or normal detail, when AXM may group that work while naming small interrupted groups.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics", "extension-adoption"],
  boundary: "memory",
  boundaryRationale:
    "The reason is the sentence a producer settled its unit with, carried on the resolution. Which units fail, and why, belongs to those producers and is not decided here.",
  methods: ["example", "property"],
  derivedFrom: ["cli/mutations-are-closure-atomic"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
  limitations: [
    {
      limitation:
        "Examples and the property drive the settled operation document. That a producer settles a failed unit with a reason at all is witnessed by the producers' own tests, not decided here.",
      retirementCondition:
        "Bind producer evidence here if a producer is ever allowed to settle a unit unsettled without a stated reason.",
    },
  ],
});

/** The widths a supported terminal takes, and the stream that has none. */
const WIDTHS: ReadonlyArray<PaintWidth> = [40, 60, 80, 100, 120, "unbounded"];

const VERBOSITIES = ["quiet", "normal", "verbose"] as const;

const presentation = operationPresentation({
  imperative: "update",
  past: "Updated",
  gerund: "Updating",
});

const artifact = (version: string): JobStepArtifact => ({
  path: "agent_extensions/reviewer",
  scope: "project",
  change: "updated",
  previousVersion: version,
});

const resultOf = (units: ReadonlyArray<UnitResult<unknown>>): OperationResult<unknown> =>
  makeOperationResult({
    name: "Update extensions",
    description: Option.none(),
    mode: "apply",
    presentation,
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units,
  });

/**
 * The painted document with its whitespace removed. Wrapping is the painter's
 * business: what this specification requires is that the text is all there,
 * not which line each word landed on.
 */
const compact = (value: string): string => value.replaceAll(/\s+/gu, "");

const paintedAt = (
  operationResult: OperationResult<unknown>,
  width: PaintWidth,
  verbosity: "quiet" | "normal" | "verbose",
): string =>
  compact(
    paintText(operationDoc(operationResult, { verbosity }), { width, colors: false }).join("\n"),
  );

/** Every bounded width, the unbounded stream, and both detail levels. */
const everywhere = (
  operationResult: OperationResult<unknown>,
  check: (painted: string, where: string) => void,
): void => {
  for (const width of WIDTHS) {
    for (const verbosity of VERBOSITIES) {
      check(paintedAt(operationResult, width, verbosity), `${String(width)} ${verbosity}`);
    }
  }
};

/**
 * A reason as a row states it: its producer's sentence, naming its own unit as
 * `this extension` beneath the row, or `each extension` where several units
 * share it and it is stated once.
 */
const asStated = (reason: string, label: string, form: "this" | "each" = "this"): string =>
  reason.replaceAll(label, `${form} extension`);

const REGISTRY_REFUSED =
  "The registry refused the request while resolving @acme/subagents/reviewer, and the installed version is still in place.";

/**
 * One unit per way a unit can fail to settle, and the reason each one owes its
 * reader. Every row of this table is required at every width and verbosity.
 */
const cases: ReadonlyArray<{
  readonly name: string;
  readonly unit: UnitResult<unknown>;
  readonly reason: string;
}> = [
  {
    name: "a failed unit states the reason its producer settled it with",
    unit: {
      id: "reviewer",
      label: "@acme/subagents/reviewer",
      state: "failed",
      disposition: "restored",
      message: REGISTRY_REFUSED,
      artifact: artifact("0.9.0"),
    },
    reason: asStated(REGISTRY_REFUSED, "@acme/subagents/reviewer"),
  },
  {
    name: "a blocked unit states the condition that holds it",
    unit: {
      id: "reviewer",
      label: "@acme/subagents/reviewer",
      state: "blocked",
      disposition: "untouched",
      message: "Two settings ask for versions of this extension that cannot both hold.",
      blocking: {
        class: "precondition-unmet",
        subject: "@acme/subagents/reviewer",
        phase: "validation",
        detail: "Two settings ask for versions of this extension that cannot both hold.",
      },
      artifact: artifact("0.9.0"),
    },
    reason: "Two settings ask for versions of this extension that cannot both hold.",
  },
  {
    name: "a rolled-back unit states why its closure was undone",
    unit: {
      id: "reviewer",
      label: "@acme/subagents/reviewer",
      state: "rolled-back",
      disposition: "restored",
      message: "A later member of the same pack failed, so this one was undone.",
      artifact: artifact("0.9.0"),
    },
    reason: "A later member of the same pack failed, so this one was undone.",
  },
  {
    name: "a unit interrupted in flight states that it was",
    unit: {
      id: "reviewer",
      label: "@acme/subagents/reviewer",
      state: "interrupted",
      disposition: "restored",
      artifact: artifact("0.9.0"),
    },
    reason: "interrupted while running",
  },
  {
    name: "a unit the operation stopped before states what stopped it",
    unit: {
      id: "reviewer",
      label: "@acme/subagents/reviewer",
      state: "planned",
      artifact: artifact("0.9.0"),
    },
    reason: "The operation stopped before this extension.",
  },
  {
    name: "a unit blocked by the operation stopping states the condition it names",
    unit: {
      id: "reviewer",
      label: "@acme/subagents/reviewer",
      state: "blocked",
      message: "not attempted: the operation was interrupted",
      blocking: {
        class: "operation-aborted",
        subject: "@acme/subagents/reviewer",
        phase: "apply",
        detail: "not attempted: the operation was interrupted",
      },
      artifact: artifact("0.9.0"),
    },
    reason: "not attempted: the operation was interrupted",
  },
  {
    name: "a failed unit whose producer said nothing says that it said nothing",
    unit: {
      id: "reviewer",
      label: "@acme/subagents/reviewer",
      state: "failed",
      artifact: artifact("0.9.0"),
    },
    reason: "no reason was reported",
  },
];

describe("An unsettled unit states its reason", () => {
  it("distinguishes a refused sync downgrade from the version that stayed in place", () => {
    const source = {
      kind: "registry",
      identity: "@acme/skills/triage",
      locator: "https://example.test",
    };
    const transition: MaterializationTransition = {
      type: "skill",
      name: "triage",
      previous: { source, version: "2.1.0" },
      proposed: { source, version: "1.0.0" },
      observedReason: "missing",
      downgrade: true,
    };
    const result = resultOf([
      {
        id: "skill:triage",
        label: materializationTransitionLabel(transition),
        transitions: [transition],
        state: "failed",
        disposition: "restored",
        message: "The registry refused access.",
      },
      {
        id: "review",
        label: "review",
        state: "committed",
        artifact: { ...artifact("0.9.0"), version: "1.0.0" },
      },
    ]);
    everywhere(result, (painted, where) => {
      for (const fact of [
        "triage",
        "The registry refused access.",
        "Changes for this item were rolled back.",
        "@acme/skills/triage",
        "2.1.0",
        "1.0.0",
        "Downgrade",
      ])
        expect(painted, where).toContain(compact(fact));
      expect(painted, where).not.toMatch(/source=|reason=|downgrade=/u);
    });
  });

  it("keeps credentials out of a requested source even when its identity is the URL", () => {
    const identity = "https://example.test/review?X-Amz-Signature=private-value";
    const change: MaterializationTransition = {
      type: "skill",
      name: "review",
      previous: null,
      proposed: { source: { kind: "http", identity, locator: identity }, version: null },
      observedReason: "missing",
      downgrade: false,
    };
    const result = resultOf([
      {
        id: "skill:review",
        label: materializationTransitionLabel(change),
        transitions: [change],
        state: "failed",
        message: "The source was unavailable.",
      },
    ]);
    everywhere(result, (painted, where) => {
      expect(painted, where).not.toContain("private-value");
      expect(painted, where).toContain(compact("protected source"));
    });
  });

  it.each([true, false])(
    "preserves the earlier commit when interrupting apply (restoring=%s)",
    (restoresOnFailure) => {
      const result = makeInterruptionResult(
        { mode: "apply", planName: "Sync", replayCommand: "axm sync" },
        Option.some({
          name: "Sync",
          description: Option.none(),
          mode: "apply",
          candidateId: "sync",
          atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
          phase: "apply",
          startedUnitIds: ["review", "triage"],
          plannedUnits: ["review", "triage", "later"].map((id): UnitResult<unknown> => ({
            id,
            label: id,
            state: "ready",
            proposal: "created",
          })),
          completedSteps: [
            {
              key: "review",
              label: "review",
              proposal: "created",
              result: {
                result: "success",
                message: "Installed review",
                artifact: { scope: "project", path: ".agents/skills/review", change: "created" },
              },
            },
          ],
          restoresOnFailure,
        }),
        "SIGINT",
        [],
      );
      expect(result.recovery?.retained).toEqual([".agents/skills/review"]);
      everywhere(result, (painted, where) => {
        for (const fact of [
          "Interrupted",
          "exit 130",
          "review",
          "triage",
          "later",
          "1 not tried",
          restoresOnFailure ? "partial work kept" : "couldn't confirm which changes were made",
        ])
          expect(painted, where).toContain(compact(fact));
        expect(painted, where).not.toMatch(/allchangesrolledback|resume|nothingchanged/iu);
        expect(painted, where).toContain(
          compact(restoresOnFailure ? "rolled back" : "interrupted while running"),
        );
      });
    },
  );

  it("names interrupted work without claiming that unverified destinations exist", () => {
    const result = makeOperationResult({
      name: "Sync workspace",
      mode: "apply",
      description: Option.none(),
      atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
      interruption: { signal: "SIGINT", disposition: "untouched" },
      units: ["review", "triage"].map((name) => ({
        id: name,
        label: name,
        state: "ready" as const,
        proposal: "updated" as const,
        artifact: {
          ...artifact("0.9.0"),
          references: [
            {
              path: name,
              state: "unknown" as const,
              reason: "Destination depends on the package files.",
            },
          ],
        },
      })),
    });
    everywhere(result, (painted, where) => {
      for (const fact of [
        "Interrupted",
        "no changes made",
        "2 not tried",
        "review",
        "triage",
        "Unverified locations",
      ])
        expect(painted, where).toContain(compact(fact));
      expect(painted, where).not.toContain(compact("existing items"));
      expect(
        painted.split(compact("Destination depends on the package files.")),
        where,
      ).toHaveLength(2);
    });
  });

  it.each(cases)("$name", ({ unit, reason }) => {
    everywhere(resultOf([unit]), (painted, where) => {
      expect(painted, where).toContain(compact(reason));
    });
  });

  it("states every reason of a realistic partial operation at every width", () => {
    // The producer's sentence is the failure's detail; the message it settled
    // the unit with appends the category code, which is the machine's.
    const reasons = partialUpdate.units.flatMap((unit) =>
      unit.state === "failed" && unit.error !== undefined
        ? [{ reason: unit.error.detail, label: unit.label }]
        : [],
    );
    expect(reasons.length).toBeGreaterThan(1);
    everywhere(partialUpdate, (painted, where) => {
      for (const { reason, label } of reasons) {
        // Beneath its own row, or once for every unit that shares it.
        const stated = [asStated(reason, label), asStated(reason, label, "each")].map(compact);
        expect(
          stated.some((form) => painted.includes(form)),
          `${where}: ${reason}`,
        ).toBe(true);
      }
      expect(painted, where).not.toContain(compact("(timeout)"));
    });
  });

  it("says the state unsettled units were left in once when they share one", () => {
    const operationResult = resultOf([
      { ...cases[0]?.unit, id: "a", label: "a" } as UnitResult<unknown>,
      { ...cases[0]?.unit, id: "b", label: "b" } as UnitResult<unknown>,
      {
        id: "c",
        label: "c",
        state: "committed",
        artifact: { ...artifact("0.9.0"), version: "1.0.0" },
      },
    ]);
    everywhere(operationResult, (painted, where) => {
      expect(painted, where).toContain(
        compact("Changes to extensions AXM couldn't update were rolled back."),
      );
      expect(painted, where).not.toContain(compact("changes were rolled back"));
    });
  });

  it("lets a verdict that says nothing changed state what every unit was left in", () => {
    const operationResult = resultOf([
      { ...cases[0]?.unit, id: "a", label: "a" } as UnitResult<unknown>,
      { ...cases[0]?.unit, id: "b", label: "b" } as UnitResult<unknown>,
    ]);
    everywhere(operationResult, (painted, where) => {
      expect(painted, where).toContain(compact("Nothing updated  all changes rolled back"));
      expect(painted, where).not.toContain(compact("changes were rolled back"));
    });
  });

  it("counts the units the operation never reached where another row says what stopped it", () => {
    const operationResult = resultOf([
      { ...cases[0]?.unit, id: "a", label: "a" } as UnitResult<unknown>,
      { ...cases[4]?.unit, id: "b", label: "@acme/skills/b" } as UnitResult<unknown>,
      { ...cases[4]?.unit, id: "c", label: "@acme/skills/c" } as UnitResult<unknown>,
    ]);
    for (const width of WIDTHS) {
      for (const verbosity of ["quiet", "normal"] as const) {
        const painted = paintedAt(operationResult, width, verbosity);
        // The row is labelled `a`, which is no identity, so its reason keeps the name it gives.
        expect(painted, `${String(width)} ${verbosity}`).toContain(compact(REGISTRY_REFUSED));
        expect(painted, `${String(width)} ${verbosity}`).toContain(
          compact("2 extensions not tried"),
        );
        expect(painted, `${String(width)} ${verbosity}`).not.toContain(compact("@acme/skills/b"));
      }
      // Verbose names each of them with its own reason; a narrow terminal
      // shortens the names, so they are read whole from the unbounded stream.
      const verbose = paintedAt(operationResult, width, "verbose");
      expect(
        verbose.split(compact("The operation stopped before this extension.")),
        `${String(width)} verbose`,
      ).toHaveLength(3);
    }
    const unbounded = paintedAt(operationResult, "unbounded", "verbose");
    for (const name of ["@acme/skills/b", "@acme/skills/c"])
      expect(unbounded).toContain(compact(name));
  });

  it("says it on each row when unsettled units were left in different states", () => {
    const operationResult = resultOf([
      { ...cases[0]?.unit, id: "a", label: "a" } as UnitResult<unknown>,
      {
        ...cases[0]?.unit,
        id: "b",
        label: "b",
        disposition: "retained",
      } as UnitResult<unknown>,
    ]);
    everywhere(operationResult, (painted, where) => {
      expect(painted, where).toContain(compact("Changes for this item were rolled back."));
      expect(painted, where).toContain(compact("Some changes were kept."));
      expect(painted, where).not.toContain(compact("Changes to extensions AXM couldn't update"));
    });
  });
});
