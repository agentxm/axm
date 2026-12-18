/** Release-age decisions shared by interactive approval and operation output. */
import * as Schema from "effect/Schema";
import {
  ReleaseAgeAdmissionSchema,
  releaseAgeAdmissions,
  renderConfirmationRecoveryCommand,
  type CommandInvocation,
  type OperationResult,
} from "@agentxm/workspace-kernel/operations";
import { formatMinimumReleaseAgeSeconds } from "@agentxm/workspace-kernel/resolution";
import * as textFormat from "./screen/paint-text.js";
import { count, moment, factParts, invocation, type FormatLine } from "./screen/index.js";

const ReleaseAgeRecordSchema = Schema.Struct({
  reason: Schema.Literal("minimum-release-age"),
  target: Schema.String,
  dependencyPath: Schema.Array(Schema.String),
  requestedRange: Schema.optional(Schema.String),
  currentVersion: Schema.optional(Schema.String),
  selectedVersion: Schema.optional(Schema.String),
  candidateVersion: Schema.String,
  publishedAt: Schema.String,
  eligibleAt: Schema.String,
  minimumReleaseAgeSeconds: Schema.Number,
}).annotate({
  identifier: "ReleaseAgeRecord",
  title: "Release Age Record",
  description: "One minimum-release-age holdback decision.",
});

const ReleaseAgeBypassSchema = Schema.Union([
  Schema.Struct({
    ...ReleaseAgeRecordSchema.fields,
    admission: ReleaseAgeAdmissionSchema,
    bypassCause: Schema.Literal("exclude"),
    exemptionScope: Schema.Literals(["project", "user"]),
  }),
  Schema.Struct({
    ...ReleaseAgeRecordSchema.fields,
    admission: ReleaseAgeAdmissionSchema,
    bypassCause: Schema.Literal("ignore-flag"),
  }),
]).annotate({
  identifier: "ReleaseAgeBypass",
  title: "Release Age Exemption",
  description:
    "One exemption decision. An evaluated exemption alone implies no new release. A proposed admission belongs to a preview and an admitted release to a surviving commit.",
});

type ReleaseAgeRecordView = typeof ReleaseAgeRecordSchema.Type;
type ReleaseAgeBypassView = typeof ReleaseAgeBypassSchema.Type;

export const ReleaseAgeResultSchema = Schema.Struct({
  evaluatedAt: Schema.optional(Schema.String),
  holdbackCount: Schema.optional(Schema.Number),
  holdbacks: Schema.optional(Schema.Array(ReleaseAgeRecordSchema)),
  releaseAgeBypassCount: Schema.optional(Schema.Number),
  releaseAgeBypasses: Schema.optional(Schema.Array(ReleaseAgeBypassSchema)),
});

export const releaseAgeResultFields = (operationResult: OperationResult<unknown>) =>
  operationResult.releaseAge === undefined
    ? {}
    : {
        evaluatedAt: operationResult.releaseAge.evaluatedAt,
        holdbackCount: operationResult.releaseAge.holdbacks.length,
        holdbacks: operationResult.releaseAge.holdbacks,
        releaseAgeBypassCount: operationResult.releaseAge.bypasses.length,
        releaseAgeBypasses: releaseAgeAdmissions(operationResult),
      };

// -----------------------------------------------------------------------------
// Release-age human rendering (warnings survive --quiet)
// -----------------------------------------------------------------------------

const releaseAgeWindowLabel = (records: ReadonlyArray<ReleaseAgeRecordView>): string => {
  const windows = new Set(records.map((record) => record.minimumReleaseAgeSeconds));
  const [only] = windows;
  return windows.size === 1 && only !== undefined
    ? `${formatMinimumReleaseAgeSeconds(only)} minimum release age`
    : "minimum release age";
};

const releaseAgeWaitingPeriodLabel = (records: ReadonlyArray<ReleaseAgeRecordView>): string => {
  const windows = new Set(records.map((record) => record.minimumReleaseAgeSeconds));
  const [only] = windows;
  return windows.size === 1 && only !== undefined
    ? `${formatMinimumReleaseAgeSeconds(only)} waiting period`
    : "minimum release-age waiting period";
};

const releaseAgeRequiredBy = (record: ReleaseAgeRecordView): string => {
  const root = record.dependencyPath[0];
  return root === undefined || root === record.target ? "" : ` (required by ${root})`;
};

const releaseAgeExemption = (record: ReleaseAgeBypassView): string => {
  const mechanism =
    record.bypassCause === "exclude"
      ? `${record.exemptionScope} minimumReleaseAgeExclude`
      : "--ignore-release-age for this run";
  switch (record.admission) {
    case "admitted":
      return `Allowed by ${mechanism}`;
    case "proposed":
      return `Would be allowed by ${mechanism}`;
    case "evaluated":
      return `Exemption from ${mechanism}`;
  }
};

const releaseAgeHoldbackLine = (record: ReleaseAgeRecordView): string => {
  const candidate = `${record.candidateVersion}${releaseAgeRequiredBy(record)}`;
  const selection =
    record.selectedVersion === undefined
      ? record.target
      : record.selectedVersion === record.currentVersion
        ? `Keeping ${record.target} ${record.selectedVersion}.`
        : `Selected ${record.target} ${record.selectedVersion}.`;
  return `${selection} ${candidate} becomes available ${moment(record.eligibleAt)} (published ${moment(record.publishedAt)})`;
};

/** Group only identical policy decisions with the same exact deadline. */
const releaseAgeBypassLines = (records: ReadonlyArray<ReleaseAgeBypassView>, detailed: boolean) => {
  const groups = new Map<string, Array<ReleaseAgeBypassView>>();
  for (const record of records) {
    const key = JSON.stringify([
      releaseAgeExemption(record),
      record.minimumReleaseAgeSeconds,
      record.eligibleAt,
    ]);
    const group = groups.get(key) ?? [];
    group.push(record);
    groups.set(key, group);
  }
  return [...groups.values()].flatMap((group): ReadonlyArray<FormatLine> => {
    const first = group[0];
    if (first === undefined) return [];
    const reason = releaseAgeExemption(first);
    const deadline = `otherwise held until ${moment(first.eligibleAt)}`;
    return [
      textFormat.paragraph({ text: `${reason}, ${deadline}` }),
      ...(detailed || group.length === 1
        ? group.map((release) =>
            textFormat.paragraph({
              text: `${release.target} ${release.candidateVersion}${releaseAgeRequiredBy(release)}, published ${moment(release.publishedAt)}`,
            }),
          )
        : [
            textFormat.summary({
              parts: factParts(
                group.map((release) => [
                  {
                    text: `${release.target} ${release.candidateVersion}`,
                    copyable: true as const,
                  },
                ]),
              ),
            }),
          ]),
    ];
  });
};

const RELEASE_AGE_OVERRIDE = "--ignore-release-age";

/**
 * The one-run override, named as the emitting invocation with the override
 * appended: the kernel renders the command from the invocation's own
 * recovery, so a targeted route keeps its target and a route whose values
 * cannot be echoed safely is described without a command. An operation with
 * no invocation to replay names the override alone.
 */
const releaseAgeOverride = (recovery: CommandInvocation | undefined) =>
  recovery === undefined
    ? undefined
    : renderConfirmationRecoveryCommand(recovery, {
        approval: "none",
        additionalSwitches: [RELEASE_AGE_OVERRIDE],
      });

const releaseAgeRecovery = (
  recovery: CommandInvocation | undefined,
  holdbacks: ReadonlyArray<ReleaseAgeRecordView>,
): FormatLine => {
  const targets = Array.from(
    new Set(holdbacks.map((holdback) => holdback.dependencyPath[0] ?? holdback.target)),
  );
  const exemption =
    targets.length === 1
      ? `declare ${targets[0]} in minimumReleaseAgeExclude`
      : "declare them in minimumReleaseAgeExclude";
  const command = releaseAgeOverride(recovery);
  const options = `Wait, pin an eligible version, or ${exemption}.\nFor a one-time exception, rerun`;
  return textFormat.paragraph({
    text:
      command === undefined
        ? `${options} the same command with ${RELEASE_AGE_OVERRIDE}.`
        : [{ text: options + " " }, ...invocation(command), { text: "." }],
  });
};

/** Several dependency routes may explain a single affected release. */
const releaseCount = (records: ReadonlyArray<ReleaseAgeRecordView>) =>
  new Set(records.map(({ target, candidateVersion }) => JSON.stringify([target, candidateVersion])))
    .size;

export const releaseAgeDoc = (
  recovery: CommandInvocation | undefined,
  result: Pick<typeof ReleaseAgeResultSchema.Type, "holdbacks" | "releaseAgeBypasses">,
  options?: { readonly detailed?: boolean },
): ReadonlyArray<FormatLine> => {
  const holdbacks = result.holdbacks ?? [];
  const withheld = releaseCount(holdbacks);
  const detailed = options?.detailed === true;
  return [
    ...(holdbacks.length === 0
      ? []
      : [
          textFormat.callout({
            tone: "warn",
            title: `${count(withheld, "newer release")} ${withheld === 1 ? "is" : "are"} still in the ${releaseAgeWaitingPeriodLabel(holdbacks)}`,
            children: [
              ...holdbacks.map((holdback) =>
                textFormat.paragraph({
                  text: releaseAgeHoldbackLine(holdback),
                }),
              ),
              releaseAgeRecovery(recovery, holdbacks),
            ],
          }),
        ]),
    ...ReleaseAgeAdmissionSchema.literals.flatMap((admission) => {
      if (admission === "evaluated" && !detailed) return [];
      const records = (result.releaseAgeBypasses ?? []).filter(
        (record) => record.admission === admission,
      );
      if (records.length === 0) return [];
      const title =
        admission === "evaluated"
          ? `${count(records.length, "exemption")} evaluated without a new admission`
          : `${count(releaseCount(records), "release")} ${admission === "proposed" ? "would be allowed" : "allowed"} before the ${releaseAgeWindowLabel(records)}`;
      return [
        textFormat.callout({
          tone: admission === "evaluated" ? "info" : "warn",
          title,
          children: releaseAgeBypassLines(records, detailed),
        }),
      ];
    }),
  ];
};
