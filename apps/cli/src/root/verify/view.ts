import * as textFormat from "../../screen/paint-text.js";
import type { ReleaseVerificationDocument } from "@agentxm/workspace-features/publishing";
import type { FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

import {
  capitalized,
  conditionDoc,
  moment,
  NO_CHANGES_MADE,
  count,
  suggestionsDoc,
  factParts,
  tableDoc,
  type Lines,
  type FormatLine,
} from "../../screen/index.js";

type Release = ReleaseVerificationDocument["releases"][number];
type Assessment = Release["presence"];
type Check = "presence" | "identity" | "archive";

const CHECKS: ReadonlyArray<Check> = ["presence", "identity", "archive"];

const SELECTED_BY: Readonly<Record<ReleaseVerificationDocument["registry"]["selectedBy"], string>> =
  {
    flag: "selected by --registry",
    "publish-result": "recorded by the publish result",
    default: "the default Registry",
  };

const EXPECTATION_SOURCE: Readonly<Record<NonNullable<Release["expectation"]>["source"], string>> =
  {
    flag: "--integrity",
    "publish-result": "the publish result",
  };

/**
 * One cell: the conclusion, and the finding that decided it. An unknown
 * conclusion names the Registry failure category that lost its evidence, so
 * rows that lost evidence to different categories stay distinct.
 */
const cell = (assessment: Assessment): string => {
  switch (assessment.conclusion) {
    case "satisfied":
      return "satisfied";
    case "attention-required":
      return assessment.finding?.replaceAll("-", " ") ?? "needs attention";
    case "unknown":
      return assessment.failure === undefined
        ? "unknown"
        : `unknown (${assessment.failure.category})`;
    case "not-applicable":
      return "not assessed";
  }
};

/** Only the feature verdict decides which releases need attention. */
const verdict = (
  document: ReleaseVerificationDocument,
  affected: ReadonlySet<string>,
): FormatLine => {
  const { releases } = document;
  const total = releases.length;
  const passed = total - affected.size;
  const missing = releases.filter((release) => release.presence.finding === "version-missing");
  const [first] = missing;
  const incompleteOnly = document.verdict.reasons.every(
    (reason) => reason.code === "incomplete-assessment",
  );
  const successful = releases.every((release) => release.identity.conclusion === "satisfied")
    ? `${count(total, "release")} present, identity and archive checks passed`
    : `${count(total, "release")} present, ${count(total, "archive")} checked`;
  const problem =
    first === undefined
      ? incompleteOnly
        ? `Verification incomplete for ${count(affected.size, "release")}`
        : `${count(affected.size, "release")} need${affected.size === 1 ? "s" : ""} attention`
      : missing.length === 1
        ? `Missing version ${first.id}`
        : `${count(missing.length, "version")} missing`;
  return textFormat.headline({
    tone: document.verdict.ok ? "ok" : "warn",
    verdict: true,
    text: document.verdict.ok ? successful : problem,
    aside: factParts([
      !document.verdict.ok && total > 1
        ? `${passed} of ${total} releases passed the applicable checks`
        : undefined,
      document.selection.requests.length === total
        ? undefined
        : `${document.selection.requests.length} requested, ${total} distinct`,
      NO_CHANGES_MADE,
    ]),
  });
};

/** What a finding means, stated with the facts that decided it. */
const findingNote = (release: Release, check: Check): string | undefined => {
  const finding = release[check].finding;
  if (finding === undefined) return undefined;
  switch (finding) {
    case "extension-unavailable":
      return `${release.id}: the Registry returned no metadata for this extension; it is absent or not visible to this caller, and the Registry does not say which.`;
    case "version-missing":
      return "Confirm the requested version and registry before publishing.";
    case "integrity-mismatch":
      return `${release.id}: the Registry records integrity ${release.observed?.integrity ?? "unknown"}, but ${release.expectation === undefined ? "the expectation" : EXPECTATION_SOURCE[release.expectation.source]} expects ${release.expectation?.integrity ?? "unknown"}.`;
  }
};

/**
 * Why an assessment did not complete, with the Registry client's failure when
 * it has one. The fact carries no release, so releases that share it share
 * one note.
 */
interface CoverageFact {
  readonly key: string;
  readonly verb: string;
  readonly reason: string;
}

const coverageFact = (release: Release, check: Check): CoverageFact | undefined => {
  const assessment = release[check];
  const failure =
    assessment.failure === undefined
      ? ""
      : ` ${assessment.failure.category}: ${assessment.failure.message}`;
  const fact = (verb: string, reason: string): CoverageFact => ({
    key: JSON.stringify([check, verb, reason]),
    verb: `${check} ${verb}`,
    reason,
  });
  switch (assessment.coverage.state) {
    case "complete":
      return undefined;
    case "incomplete":
      return fact("not established", `${assessment.coverage.reasons.join(" ")}${failure}`);
    case "not-applicable":
      return fact("not assessed", assessment.coverage.reason);
  }
};

const yankNote = (release: Release): string | undefined => {
  const observed = release.observed;
  if (observed?.yanked !== true) return undefined;
  const facts = [
    observed.yankedAt === undefined ? undefined : `at ${moment(observed.yankedAt)}`,
    observed.yankCategory === undefined ? undefined : `as ${observed.yankCategory}`,
    observed.yankMessage === undefined ? undefined : `(${observed.yankMessage})`,
  ].filter((fact) => fact !== undefined);
  return `${release.id}: yanked${facts.length === 0 ? "" : ` ${facts.join(" ")}`}; a yanked version is still present.`;
};

/** Explain shared evidence once. Attach exceptions only to the releases they concern. */
const notes = (releases: ReadonlyArray<Release>): ReadonlyArray<string> => {
  const entries = new Set<string>();
  const shared = new Map<string, { readonly fact: CoverageFact; readonly ids: Array<string> }>();
  for (const release of releases) {
    for (const check of CHECKS) {
      const finding = findingNote(release, check);
      if (finding !== undefined) entries.add(finding);
      const fact = coverageFact(release, check);
      if (fact === undefined) continue;
      const group = shared.get(fact.key);
      if (group === undefined) shared.set(fact.key, { fact, ids: [release.id] });
      else group.ids.push(release.id);
    }
    const yank = yankNote(release);
    if (yank !== undefined) entries.add(yank);
  }
  for (const { fact, ids } of shared.values()) {
    const subject = ids.length === releases.length ? "" : ` for ${ids.join(", ")}`;
    entries.add(`${capitalized(fact.verb)}${subject}. ${fact.reason}`);
  }
  return [...entries];
};

export const releaseVerificationDoc = (
  document: ReleaseVerificationDocument,
  suggestions: ReadonlyArray<FailureSuggestedAction> = [],
): Lines => {
  const affected = new Set(document.verdict.reasons.flatMap((reason) => reason.refs));
  const explained = notes(document.releases);
  return [
    verdict(document, affected),
    textFormat.summary({
      parts: factParts([
        `${document.registry.name} (${document.registry.endpoint})`,
        SELECTED_BY[document.registry.selectedBy],
      ]),
    }),
    ...(explained.length === 0
      ? []
      : [
          conditionDoc({
            tone: document.verdict.ok ? "info" : "warn",
            title: "Check details",
            body: explained,
          }),
        ]),
    ...tableDoc(
      document.releases,
      [
        { header: "Release", role: "name", value: (release) => release.id },
        { header: "Presence", priority: "required", value: (release) => cell(release.presence) },
        { header: "Identity", priority: "required", value: (release) => cell(release.identity) },
        { header: "Archive", priority: "required", value: (release) => cell(release.archive) },
      ],
      { mark: (release) => (affected.has(release.id) ? "warn" : undefined) },
    ),
    ...suggestionsDoc(suggestions),
  ];
};
