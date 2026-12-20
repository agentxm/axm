/** Release-age decisions shared by interactive approval and operation output. */
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import {
  ReleaseAgeAdmissionSchema,
  releaseAgeAdmissions,
  nestedMembers,
  proposesChange,
  type JobStepArtifact,
  renderConfirmationRecoveryCommand,
  type CommandInvocation,
  type OperationResult,
} from "@agentxm/workspace-kernel/operations";
import { parseExtensionFqnParts } from "@agentxm/extension-model/unstable/extensions";
import { toStepKey } from "@agentxm/workspace-kernel/reconciliation";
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
    exceptionScope: Schema.Literals(["project", "user"]),
  }),
  Schema.Struct({
    ...ReleaseAgeRecordSchema.fields,
    admission: ReleaseAgeAdmissionSchema,
    bypassCause: Schema.Literal("ignore-flag"),
  }),
]).annotate({
  identifier: "ReleaseAgeBypass",
  title: "Release Age Exception",
  description:
    "One exception decision. An evaluated exception alone implies no new release. A proposed admission belongs to a preview and an admitted release to a surviving commit.",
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

const releaseAgeWaitingPeriodLabel = (records: ReadonlyArray<ReleaseAgeRecordView>): string => {
  const windows = new Set(records.map((record) => record.minimumReleaseAgeSeconds));
  const [only] = windows;
  return windows.size === 1 && only !== undefined
    ? `${formatMinimumReleaseAgeSeconds(only)} waiting period`
    : "minimum release-age waiting period";
};

const releaseAgeRequiredBy = (record: ReleaseAgeRecordView): string => {
  const parents = record.dependencyPath.filter((target) => target !== record.target);
  return parents.length === 0 ? "" : ` (required by ${parents.reverse().join(", then by ")})`;
};

const releaseAgeException = (record: ReleaseAgeBypassView): string => {
  const mechanism =
    record.bypassCause === "exclude"
      ? `${record.exceptionScope} minimumReleaseAgeExclude`
      : "--ignore-release-age for this run";
  switch (record.admission) {
    case "admitted":
      return `Allowed by ${mechanism}`;
    case "proposed":
      return `Would be allowed by ${mechanism}`;
    case "evaluated":
      return `Exception from ${mechanism}`;
  }
};

const releaseAgeHoldbackLine = (record: ReleaseAgeRecordView, detailed: boolean): string => {
  const candidate = `${record.candidateVersion}${releaseAgeRequiredBy(record)}`;
  const selection =
    record.selectedVersion === undefined
      ? record.target
      : record.selectedVersion === record.currentVersion
        ? `Keeping ${record.target} ${record.selectedVersion}.`
        : `Selected ${record.target} ${record.selectedVersion}.`;
  const availability = `${selection} ${candidate} becomes available ${moment(record.eligibleAt)}`;
  return detailed ? `${availability} (published ${moment(record.publishedAt)})` : availability;
};

const releaseKey = ({ target, candidateVersion }: ReleaseAgeRecordView) =>
  JSON.stringify([target, candidateVersion]);

/** The preview ledger and its terminal evidence are painted separately. Resolve
 * both from the same bound units, never by searching the formatted row text. */
export const releaseAgeRows = (operation: OperationResult<unknown>) => {
  const marked = new Set<JobStepArtifact>();
  const represented = new Set<string>();
  const decisions = operation.releaseAge?.bypasses ?? [];
  if (decisions.length === 0) return { marked, represented };
  // Index each binding once, even when a Pack has many excepted members.
  const bindings = new Map<string, string | null>();
  const rowKey = (owner: string, id: string, version: string) =>
    JSON.stringify([owner, id, version]);
  for (const decision of decisions) {
    const extension = parseExtensionFqnParts(decision.target);
    if (extension === undefined) continue;
    const release = releaseKey(decision);
    for (const owner of decision.proposedBy) {
      for (const id of [decision.target, toStepKey(extension)]) {
        const key = rowKey(owner, id, decision.candidateVersion);
        const previous = bindings.get(key);
        // Two different publishers can have the same local extension name.
        bindings.set(key, previous === undefined || previous === release ? release : null);
      }
    }
  }
  const seenMembers = new Set<string>();
  for (const unit of operation.units) {
    if (unit.artifact === undefined || unit.artifact.packWithdrawal !== undefined) continue;
    if (
      operation.mode === "preview"
        ? unit.state !== "ready" || !proposesChange(unit.proposal)
        : unit.state !== "committed"
    )
      continue;
    const match = (id: string, artifact: JobStepArtifact) => {
      if (
        artifact.version === undefined ||
        (artifact.change !== "created" && artifact.change !== "updated")
      )
        return;
      const release = bindings.get(rowKey(unit.id, id, artifact.version));
      if (release === null || release === undefined) return;
      marked.add(artifact);
      represented.add(release);
    };
    match(unit.id, unit.artifact);
    for (const member of nestedMembers(unit)) {
      if (!member.changed || seenMembers.has(member.id)) continue;
      seenMembers.add(member.id);
      match(member.id, member.artifact);
    }
  }
  return { marked, represented };
};

/** Group at the precision the reader sees. The machine records remain exact. */
const releaseAgeBypassLines = (
  records: ReadonlyArray<ReleaseAgeBypassView>,
  detailed: boolean,
  represented?: ReadonlySet<string>,
) => {
  const groups = Object.values(
    Arr.groupBy(records, (record) =>
      JSON.stringify([
        record.admission,
        record.bypassCause,
        record.bypassCause === "exclude" ? record.exceptionScope : undefined,
        record.minimumReleaseAgeSeconds,
        moment(record.eligibleAt),
      ]),
    ),
  );
  return groups.map((group) => {
    const first = group[0];
    const releases = new Map(group.map((record) => [releaseKey(record), record]));
    const window = `${formatMinimumReleaseAgeSeconds(first.minimumReleaseAgeSeconds)} minimum release age`;
    const proposed = first.admission === "proposed";
    const subject = count(releases.size, "release");
    const title =
      first.admission === "evaluated"
        ? `${count(group.length, "exception")} evaluated without a new admission`
        : first.bypassCause === "exclude"
          ? `${subject} ${proposed ? "would use" : "used"} a ${first.exceptionScope} exception to the ${window}`
          : `${subject} ${proposed ? "would be allowed" : "allowed"} before the ${window}`;
    const deadline = `Normally eligible ${moment(first.eligibleAt)}`;
    const reason = detailed
      ? releaseAgeException(first)
      : first.bypassCause === "ignore-flag"
        ? "--ignore-release-age for this run"
        : undefined;
    const names = [...releases].filter(([key]) => groups.length > 1 || !represented?.has(key));
    const children: Array<FormatLine> = [textFormat.paragraph({ text: deadline })];
    if (reason !== undefined) children.unshift(textFormat.paragraph({ text: reason }));
    if (detailed) {
      for (const release of group) {
        children.push(
          textFormat.paragraph({
            text: `${release.target} ${release.candidateVersion}${releaseAgeRequiredBy(release)}, published ${moment(release.publishedAt)}`,
          }),
        );
      }
    } else if (names.length > 0) {
      children.push(
        textFormat.summary({
          parts: factParts(
            names.map(([, release]) => [
              { text: `${release.target} ${release.candidateVersion}`, copyable: true as const },
            ]),
          ),
        }),
      );
    }
    return textFormat.callout({
      tone: first.admission === "evaluated" ? "info" : "warn",
      title,
      children,
    });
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
  const exception =
    targets.length === 1
      ? `declare ${targets[0]} in minimumReleaseAgeExclude`
      : "declare them in minimumReleaseAgeExclude";
  const command = releaseAgeOverride(recovery);
  const options = `Wait, pin an eligible version, or ${exception}.\nFor a one-time exception, rerun`;
  return textFormat.paragraph({
    text:
      command === undefined
        ? `${options} the same command with ${RELEASE_AGE_OVERRIDE}.`
        : [{ text: options + " " }, ...invocation(command), { text: "." }],
  });
};

/** Several dependency routes may explain a single affected release. */
const releaseCount = (records: ReadonlyArray<ReleaseAgeRecordView>) =>
  new Set(records.map(releaseKey)).size;

export const releaseAgeDoc = (
  recovery: CommandInvocation | undefined,
  result: Pick<typeof ReleaseAgeResultSchema.Type, "holdbacks" | "releaseAgeBypasses">,
  options?: { readonly detailed?: boolean; readonly represented?: ReadonlySet<string> },
): ReadonlyArray<FormatLine> => {
  const holdbacks = result.holdbacks ?? [];
  const withheld = releaseCount(holdbacks);
  const detailed = options?.detailed === true;
  return [
    ...(holdbacks.length === 0
      ? []
      : [
          textFormat.callout({
            tone: "info",
            title: `${count(withheld, "newer release")} ${withheld === 1 ? "is" : "are"} still in the ${releaseAgeWaitingPeriodLabel(holdbacks)}`,
            children: [
              ...holdbacks.map((holdback) =>
                textFormat.paragraph({
                  text: releaseAgeHoldbackLine(holdback, detailed),
                }),
              ),
              releaseAgeRecovery(recovery, holdbacks),
            ],
          }),
        ]),
    ...releaseAgeBypassLines(
      (result.releaseAgeBypasses ?? []).filter(
        (record) => detailed || record.admission !== "evaluated",
      ),
      detailed,
      options?.represented,
    ),
  ];
};
