import type { PublishResult } from "@agentxm/workspace-features/publishing";

import {
  NOT_TRIED,
  blockingClass,
  capitalized,
  count,
  duration,
  exitPhrase,
  interruptionPhrase,
  NO_CHANGES_MADE,
  verdictFacts,
  type Tone,
} from "../../screen/index.js";
import { ALREADY_PUBLISHED, publishDisposition, publishOutcome } from "./phrases.js";
import {
  distinct,
  versionedPublishIdentity,
  type PlacedPublication,
  type PublishStanding,
} from "./standing.js";

/** The counts a problem verdict carries as its aside, in ledger order. */
const tally = (
  placed: ReadonlyArray<PlacedPublication>,
  exitCode: number,
): ReadonlyArray<string> => {
  const counted = (standing: PublishStanding, word: string): string | undefined => {
    const value = placed.filter((entry) => entry.standing === standing).length;
    return value === 0 ? undefined : `${String(value)} ${word}`;
  };
  return [
    counted("published", publishOutcome("published")),
    counted("failed", publishOutcome("failed")),
    counted("unconfirmed", publishOutcome("unconfirmed")),
    counted("blocked", publishOutcome("blocked")),
    counted("not-tried", NOT_TRIED),
    counted("already-published", ALREADY_PUBLISHED),
    exitCode === 0 ? undefined : exitPhrase(exitCode),
  ].filter((part): part is string => part !== undefined);
};

const visibilitySummary = (published: ReadonlyArray<PlacedPublication>): ReadonlyArray<string> => {
  const values = published.flatMap(({ item }) =>
    item.visibility === undefined ? [] : [item.visibility.value],
  );
  const kinds = distinct(values);
  const [only] = kinds;
  if (kinds.length === 1) return only === undefined ? [] : [only];
  return kinds.map((kind) => `${String(values.filter((value) => value === kind).length)} ${kind}`);
};

export interface PublishVerdict {
  readonly tone: Tone;
  readonly verdict: string;
  readonly aside: ReadonlyArray<string>;
  readonly reason?: string;
  readonly blocked?: true;
  readonly alone?: true;
}

const alreadyPublishedVerdict = (existing: ReadonlyArray<PlacedPublication>): string => {
  const [only] = existing;
  return existing.length === 1 && only !== undefined
    ? `${versionedPublishIdentity(only.item)} is already published`
    : `All ${String(existing.length)} selected versions are already published`;
};

const failureVerdict = (failed: number): string =>
  `Failed to publish ${count(failed, "extension")}`;

export const publishVerdictOf = (
  result: PublishResult,
  placed: ReadonlyArray<PlacedPublication>,
  options: { readonly exitCode: number; readonly elapsedMs?: number | undefined },
): PublishVerdict => {
  const inState = (standing: PublishStanding) =>
    placed.filter((entry) => entry.standing === standing);
  const toPublish = inState("to-publish");
  const published = inState("published");
  const existing = inState("already-published");
  const failed = inState("failed");
  const unconfirmed = inState("unconfirmed");
  const blocked = inState("blocked");
  const notTried = inState("not-tried");
  const skipped = inState("skipped");
  const problemAside = tally(placed, options.exitCode);

  if (result.interruption !== undefined) {
    const interrupted = interruptionPhrase(
      result.interruption.signal,
      published.length > 0 ? "retained" : unconfirmed.length > 0 ? "unknown" : "untouched",
    );
    return {
      tone: "error",
      verdict: interrupted.claim,
      aside: verdictFacts(interrupted, problemAside),
    };
  }
  const failure = result.execution.failure;
  if (
    result.mode === "preview" &&
    (failure !== undefined || failed.length > 0 || blocked.length > 0 || notTried.length > 0)
  ) {
    return {
      tone: "error",
      verdict: "Publish preview blocked. Nothing uploaded",
      aside: problemAside,
      ...(failure === undefined ? {} : { reason: failure.message }),
    };
  }
  if (placed.length === 0 && failure === undefined) {
    const { decisions, owners, scope, types } = result.selection;
    const excluded = decisions.filter((decision) => decision.disposition !== "included");
    const [only] = excluded;
    const aside =
      only !== undefined && excluded.length === 1
        ? [`${only.selector ?? only.id} ${publishDisposition(only.disposition)}`]
        : [
            `${scope} scope`,
            ...owners,
            ...types,
            ...distinct(excluded.map((decision) => publishDisposition(decision.disposition))),
          ];
    return { tone: "ok", verdict: "No extensions selected for publishing", aside, alone: true };
  }
  if (failure !== undefined) {
    const [ownCondition] = blocked;
    return ownCondition === undefined
      ? {
          tone: "error",
          verdict: failed.length > 0 ? failureVerdict(failed.length) : "Publish failed",
          aside: problemAside,
          reason: failure.message,
        }
      : {
          tone: "warn",
          verdict: "Publish is blocked",
          aside: problemAside,
          reason:
            failure.message.length > 0
              ? failure.message
              : `${capitalized(
                  blockingClass(
                    ownCondition.item.reason === "source_state_not_accepted"
                      ? "override-required"
                      : "stale-candidate",
                  ),
                )}.`,
          blocked: true,
        };
  }
  if (result.mode === "preview") {
    if (toPublish.length === 0 && existing.length > 0) {
      return { tone: "ok", verdict: alreadyPublishedVerdict(existing), aside: [], alone: true };
    }
    return {
      tone: "neutral",
      verdict: `Would publish ${count(toPublish.length, "extension")}`,
      aside: [
        existing.length === 0 ? undefined : `${String(existing.length)} ${ALREADY_PUBLISHED}`,
        NO_CHANGES_MADE,
      ].filter((part): part is string => part !== undefined),
    };
  }
  const unfinished = failed.length + unconfirmed.length + blocked.length + notTried.length;
  if (published.length > 0 && unfinished === 0) {
    return {
      tone: "ok",
      verdict: `Published ${count(published.length, "extension")}`,
      aside: [
        ...visibilitySummary(published),
        ...(options.elapsedMs === undefined ? [] : [duration(options.elapsedMs)]),
      ],
    };
  }
  if (published.length > 0)
    return { tone: "warn", verdict: "Partially published", aside: problemAside };
  if (failed.length > 0) {
    return { tone: "error", verdict: failureVerdict(failed.length), aside: problemAside };
  }
  if (unconfirmed.length > 0) {
    return {
      tone: "error",
      verdict: `Couldn't confirm publication of ${count(unconfirmed.length, "extension")}`,
      aside: problemAside,
      reason: "Retry publishing. AXM will skip versions that are already published.",
    };
  }
  if (existing.length > 0) {
    return { tone: "ok", verdict: alreadyPublishedVerdict(existing), aside: [], alone: true };
  }
  return {
    tone: "ok",
    verdict: "No extensions published",
    aside: [`${count(skipped.length, "dependency", "dependencies")} left as registry references`],
    alone: true,
  };
};
