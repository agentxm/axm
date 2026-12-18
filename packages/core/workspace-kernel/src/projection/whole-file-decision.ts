import * as Effect from "effect/Effect";
/**
 * The one write decision every whole-file projection shares. Instruction
 * copies and Subagent files reach the same answer for the same recorded row,
 * observed bytes, and current render, so their preview and blocking behaviour
 * cannot drift apart.
 */
import * as Option from "effect/Option";
import type { ProjectionDigest, RecordedManagedOutputRow } from "../workspace-state/index.js";
import { projectionIsCurrent, managedOutputDigest } from "./generation.js";

/** How the bytes a write replaces compare with what AXM last wrote there. */
export type WholeFileLastWrite = "matches" | "modified" | "unrecorded" | "absent";

export type WholeFileDecision =
  /** The recorded generation is current; nothing is written and no row changes. */
  | { readonly _tag: "current" }
  /** Write the render and record it. `lastWrite` describes what is replaced. */
  | { readonly _tag: "write"; readonly lastWrite: WholeFileLastWrite }
  /** Unrecorded bytes already equal the render; record them without writing. */
  | { readonly _tag: "record" }
  /** Unrecorded bytes differ from the render; writing needs explicit intent. */
  | { readonly _tag: "conflict" };

/**
 * Whether recorded bytes are still what AXM last wrote. Bytes equal to the
 * current render also count as matching, so a merged lockfile whose `output`
 * lags never reports an unedited file as modified.
 */
export const recordedOutputComparison = (
  recorded: RecordedManagedOutputRow,
  bytes: string,
  rendered: string,
): Effect.Effect<"matches" | "modified"> =>
  Effect.gen(function* (): Effect.fn.Return<"matches" | "modified"> {
    return bytes === rendered || (yield* managedOutputDigest(bytes)) === recorded.row.output
      ? "matches"
      : "modified";
  });

interface WholeFileInputs {
  readonly recorded: Option.Option<RecordedManagedOutputRow>;
  readonly gen: ProjectionDigest;
  readonly bytes: Option.Option<string>;
  readonly rendered: string;
  readonly replaceUnrecorded: boolean;
}

/** Apply needs only the action. Whether recorded bytes were edited describes a
 * planned write to the user and never changes which write is authorized. */
export const wholeFileAction = (args: WholeFileInputs): WholeFileDecision["_tag"] => {
  if (projectionIsCurrent(args.recorded, args.gen, Option.isSome(args.bytes))) return "current";
  if (Option.isNone(args.bytes) || Option.isSome(args.recorded)) return "write";
  if (args.bytes.value === args.rendered) return "record";
  return args.replaceUnrecorded ? "write" : "conflict";
};

/** A preview also reports what a write would replace. */
export const decideWholeFileWrite = (args: WholeFileInputs): Effect.Effect<WholeFileDecision> =>
  Effect.gen(function* (): Effect.fn.Return<WholeFileDecision> {
    const action = wholeFileAction(args);
    if (action !== "write") return { _tag: action };
    const lastWrite = Option.isNone(args.bytes)
      ? "absent"
      : Option.isNone(args.recorded)
        ? "unrecorded"
        : yield* recordedOutputComparison(args.recorded.value, args.bytes.value, args.rendered);
    return { _tag: "write", lastWrite };
  });
