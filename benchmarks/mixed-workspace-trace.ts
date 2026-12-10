import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as Schema from "effect/Schema";
import { TraceReceiptSchema } from "axm.sh/runtime";

const rows = Schema.Struct({
  Rows: Schema.Array(
    Schema.Tuple([
      Schema.String,
      Schema.String,
      Schema.Number,
      Schema.Number,
      Schema.NullOr(Schema.String),
    ]),
  ),
});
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
  const receipt = Schema.decodeUnknownSync(Schema.fromJsonString(TraceReceiptSchema))(
    fs.readFileSync(file, "utf8"),
  );
  if (!receipt.producerComplete || !receipt.timings) throw new Error("Incomplete trace receipt");
  const query =
    "select @SpanId, @Message, @Start, TotalMilliseconds(@Elapsed), @Properties.axm.operation.phase " +
    "from stream where Has(@Start) and @TraceId = '" +
    receipt.traceId +
    "' limit " +
    String(receipt.retainedSpanCount + 1);
  const querySpans = () =>
    Schema.decodeUnknownSync(Schema.fromJsonString(rows))(
      execFileSync(
        "mise",
        ["exec", "--", "seqcli", "query", "--json", "--timeout=15000", "--query", query],
        { encoding: "utf8", timeout: 25_000, maxBuffer: 16 * 1024 * 1024 },
      ),
    ).Rows;
  let spans = querySpans();
  for (let attempt = 0; spans.length !== receipt.retainedSpanCount && attempt < 5; attempt++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 800));
    spans = querySpans();
  }
  const ids = spans.map(([id]) => id).sort();
  if (createHash("sha256").update(ids.join("\n")).digest("hex") !== receipt.spanIdsSha256) {
    throw new Error("Span IDs differ from the producer's exact retained set");
  }
  const walkQuery =
    "select @Properties.axm.summary.count, @Properties.axm.work.count, " +
    "@Properties['axm.summary.duration-measured'], @Properties['axm.summary.work-duration-us'] " +
    "from stream where @TraceId = '" +
    receipt.traceId +
    "' and @Properties.axm.summary.kind = 'axm.observation.instruction-tree' limit " +
    String(receipt.aggregateEventCount + 1);
  const walkRows = Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({
        Rows: Schema.Array(
          Schema.Tuple([
            Schema.Number,
            Schema.NullOr(Schema.Number),
            Schema.NullOr(Schema.Number),
            Schema.NullOr(Schema.Number),
          ]),
        ),
      }),
    ),
  )(
    execFileSync(
      "mise",
      ["exec", "--", "seqcli", "query", "--json", "--timeout=15000", "--query", walkQuery],
      { encoding: "utf8", timeout: 25_000, maxBuffer: 2 * 1024 * 1024 },
    ),
  ).Rows;
  const instructionWalks = {
    aggregateGroupsLost: receipt.droppedAggregateEventCount > 0 || receipt.summaryOverflowCount > 0,
    count: walkRows.reduce((n, r) => n + r[0], 0),
    directoryListings: walkRows.reduce((n, r) => n + (r[1] ?? 0), 0),
    summedWalkMillis: walkRows.every((r) => r[2] === r[0] && r[3] !== null)
      ? walkRows.reduce((n, r) => n + (r[3] ?? 0) / 1000, 0)
      : null,
  };
  const root = spans.find(([id]) => id === receipt.spanId);
  if (!root) throw new Error("Invocation root was not delivered");
  const intervals: Interval[] = [];
  for (const [, name, ticks, millis, phase] of spans) {
    const kind = category(name, phase);
    if (!kind) continue;
    const offset = (ticks - root[2]) / 10_000;
    const start = Math.max(0, offset);
    const end = Math.min(root[3], offset + millis);
    if (end > start) intervals.push({ start, end, category: kind });
  }
  const boundaries = [
    ...new Set([0, root[3], ...intervals.flatMap(({ start, end }) => [start, end])]),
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
    rootMillis: root[3],
    startupMillis: receipt.timings.startupMillis,
    outsideRootAfterStartupMillis: processMillis - root[3] - receipt.timings.startupMillis,
    millisByCategory,
    overlappingProviderAndOtherPhase,
    traceId: receipt.traceId,
    retained: spans.length,
    spanIdsSha256: receipt.spanIdsSha256,
    dropped: receipt.droppedSpanCount,
    droppedAggregates: receipt.droppedAggregateEventCount,
    summaryOverflow: receipt.summaryOverflowCount,
    unrecognizedSpans: receipt.unrecognizedSpanCount,
  };
}
