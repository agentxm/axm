import { execFileSync } from "node:child_process";
import * as Effect from "effect/Effect";
import * as fs from "node:fs";
import * as Schema from "effect/Schema";
import * as Schedule from "effect/Schedule";
import {
  decodeTraceRetrieval,
  readCompletedTraceReceipt,
  readTraceTimeline,
  traceRetrievalPlan,
} from "axm.sh/runtime";

const categories = [
  "registry",
  "git",
  "acquisition",
  "validation",
  "apply",
  "preparation",
  "otherInsideRoot",
] as const;
type Category = (typeof categories)[number];
type Interval = { start: number; end: number; category: Category };

function category(name: string, phase: string | null): Category | undefined {
  if (name === "axm.http.request" || name === "axm.registry.archive-body") return "registry";
  if (name === "axm.git.operation") return "git";
  if (name === "axm.operation.phase") {
    if (phase === "acquisition") return "acquisition";
    if (phase === "validation" || phase === "verification") return "validation";
    if (phase === "apply" || phase === "restoration") return "apply";
    if (phase === "planning") return "preparation";
  }
  if (name.endsWith(".prepare") || name === "axm.resolve.desired-state") return "preparation";
  return undefined;
}

/** Attribute every interval once. Provider windows within a phase count toward the provider. */
export async function readTimingTrace(file: string, processMillis: number) {
  const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));
  const { receipt, spans, summaries } = await Effect.runPromise(
    Effect.gen(function* () {
      const input = yield* decode(fs.readFileSync(file, "utf8"));
      const receipt = yield* readCompletedTraceReceipt(input, { allowProducerLoss: true });
      const retrieval = yield* traceRetrievalPlan(receipt);
      return yield* Effect.try(() =>
        execFileSync("mise", ["exec", "--", "seqcli", ...retrieval.args], {
          encoding: "utf8",
          timeout: 25_000,
          maxBuffer: 64 * 1024 * 1024,
        }),
      ).pipe(
        Effect.flatMap(decode),
        Effect.flatMap((data) => decodeTraceRetrieval(receipt, data)),
        Effect.flatMap((tree) => readTraceTimeline(receipt, tree)),
        Effect.retry({ times: 5, schedule: Schedule.spaced("800 millis") }),
      );
    }),
  );
  const walks = summaries.work?.filter((row) => row.kind === "axm.observation.instruction-tree");
  const instructionWalks = {
    evidence: summaries.status,
    aggregateGroupsLost: receipt.droppedAggregateEventCount > 0 || receipt.summaryOverflowCount > 0,
    count: walks?.reduce((total, row) => total + row.count, 0) ?? null,
    directoryListings: walks?.every((row) => row.workCount !== null)
      ? walks.reduce((total, row) => total + (row.workCount ?? 0), 0)
      : null,
    summedWalkMillis: walks?.every((row) => row.workDurationMs !== null)
      ? walks.reduce((total, row) => total + (row.workDurationMs ?? 0), 0)
      : null,
  };
  const root = spans.find((span) => span.id === receipt.spanId);
  if (!root) throw new Error("Invocation root was not delivered");
  const intervals: Interval[] = [];
  for (const { name, startTicks, elapsedMs, phase } of spans) {
    const kind = category(name, phase);
    if (!kind) continue;
    const offset = (startTicks - root.startTicks) / 10_000;
    const start = Math.max(0, offset);
    const end = Math.min(root.elapsedMs, offset + elapsedMs);
    if (end > start) intervals.push({ start, end, category: kind });
  }
  const boundaries = [
    ...new Set([0, root.elapsedMs, ...intervals.flatMap(({ start, end }) => [start, end])]),
  ].sort((a, b) => a - b);
  const millisByCategory = {
    registry: 0,
    git: 0,
    acquisition: 0,
    validation: 0,
    apply: 0,
    preparation: 0,
    otherInsideRoot: 0,
  };
  let overlappingProviderAndOtherPhase = 0;
  for (let i = 1; i < boundaries.length; i++) {
    const start = boundaries[i - 1],
      end = boundaries[i];
    if (start === undefined || end === undefined) continue;
    const active = new Set(
      intervals.filter((x) => x.start <= start && x.end >= end).map((x) => x.category),
    );
    const chosen = categories.find((kind) => active.has(kind)) ?? "otherInsideRoot";
    millisByCategory[chosen] += end - start;
    if ((active.has("registry") || active.has("git")) && active.size > 1)
      overlappingProviderAndOtherPhase += end - start;
  }
  return {
    processMillis,
    instructionWalks,
    rootMillis: root.elapsedMs,
    startupMillis: receipt.timings.startupMillis,
    outsideRootAfterStartupMillis: processMillis - root.elapsedMs - receipt.timings.startupMillis,
    millisByCategory,
    overlappingProviderAndOtherPhase,
    traceId: receipt.traceId,
    retained: spans.length,
    retainedSpanIdentityVerified: true,
    spanIdsSha256: receipt.spanIdsSha256,
    dropped: receipt.droppedSpanCount,
    droppedAggregates: receipt.droppedAggregateEventCount,
    summaryOverflow: receipt.summaryOverflowCount,
    unrecognizedSpans: receipt.unrecognizedSpanCount,
    unrecognizedAttributes: receipt.unrecognizedAttributeCount,
  };
}
