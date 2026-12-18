import * as Effect from "effect/Effect";
/**
 * The deletion guard for whole-file projections. AXM deletes a projected file
 * only when it can show the bytes are its own last write, or the render it
 * would write now. A row is deletion evidence, never ownership: a file AXM has
 * no record of is always kept, whatever override the caller passes.
 */
import * as Option from "effect/Option";
import type { RecordedManagedOutputRow } from "../workspace-state/index.js";
import { managedOutputDigest } from "./generation.js";
import {
  DISCARD_MODIFIED_FLAG,
  type ManagedOutputOverrideFlags,
} from "./managed-output-overrides.js";

export type DeletionDecision =
  | { readonly _tag: "delete" }
  | { readonly _tag: "retain"; readonly reason: "modified" | "unrecorded" };

/**
 * Decide whether an absent or recorded file can be removed. Never discard an existing unrecorded
 * file.
 */
export const decideOutputDeletion = (args: {
  /** `None` when the path is already absent. */
  readonly bytes: Option.Option<string>;
  readonly source?: Parameters<typeof managedOutputDigest>[1];
  readonly recorded: Option.Option<RecordedManagedOutputRow>;
  /** The render AXM would write now, when the caller can compute it. */
  readonly expectedRender: Option.Option<string>;
  /** Delete recorded files even when they were modified since the last write. */
  readonly discardModified: boolean;
}): Effect.Effect<DeletionDecision> =>
  Effect.gen(function* (): Effect.fn.Return<DeletionDecision> {
    if (Option.isNone(args.bytes)) return { _tag: "delete" };
    if (Option.isNone(args.recorded)) return { _tag: "retain", reason: "unrecorded" };
    const bytes = args.bytes.value;
    if (
      args.discardModified ||
      Option.contains(args.expectedRender, bytes) ||
      (yield* managedOutputDigest(bytes, args.source)) === args.recorded.value.row.output
    )
      return { _tag: "delete" };
    return { _tag: "retain", reason: "modified" };
  });

/**
 * The warning a retained projected file reports. It names `--discard-modified`
 * only when the invocation's command offers that flag.
 */
export const retainedOutputDetail = (
  path: string,
  reason: "modified" | "unrecorded",
  posture: ManagedOutputOverrideFlags,
): string =>
  reason === "unrecorded"
    ? `Retained ${path}, which AXM has no record of writing`
    : posture.discardModified === false
      ? `Retained ${path}, modified since AXM last wrote it; rerun with ${DISCARD_MODIFIED_FLAG} to delete it`
      : `Retained ${path}, modified since AXM last wrote it`;
