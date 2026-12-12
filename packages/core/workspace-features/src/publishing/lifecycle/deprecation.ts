/**
 * `DeprecatePublishedExtension`: warning-only publisher guidance on a
 * published identity.
 *
 * Deprecation is a read-then-merge write: the edit the caller expressed is
 * merged onto the guidance the Registry currently holds, and the write is
 * conditioned on the revision that read observed.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import {
  ExtensionFqnSchema,
  formatFqn,
} from "@agentxm/extension-model/unstable/extensions";
import type { DeprecationReason } from "@agentxm/extension-model/unstable/extensions/deprecation";
import type { DeprecationReplacementIntent } from "@agentxm/registry-protocol/unstable/registry/schema";

import { parseExtensionReference, parseLifecycleFqn, selectedLifecycleRegistry } from "./registry.js";
import { publishRefused } from "../errors.js";

/** The edit a caller expressed for one field of the guidance. */
export interface DeprecationEdit {
  readonly ref: string;
  readonly reason: Option.Option<DeprecationReason>;
  readonly message: Option.Option<string>;
  readonly replacement: Option.Option<string>;
  readonly clearMessage: boolean;
  readonly clearReplacement: boolean;
}

const validation = (detail: string, suggestions?: ReadonlyArray<{ readonly description: string }>) =>
  publishRefused({
    category: "validation",
    detail,
    ...(suggestions === undefined ? {} : { suggestions }),
  });

const parseReplacementFqn = (input: string) =>
  Result.gen(function* () {
    const parsed = yield* parseLifecycleFqn(input);
    return yield* Schema.decodeUnknownResult(ExtensionFqnSchema)(formatFqn(parsed)).pipe(
      Result.mapError(() => validation(`Invalid fully qualified name: ${input}`)),
    );
  });

/** Reject flag pairs that express opposite intents for one field. */
const rejectConflictingEdit = (edit: DeprecationEdit) =>
  Option.isSome(edit.message) && edit.clearMessage
    ? Option.some(validation("--message and --clear-message cannot be combined."))
    : Option.isSome(edit.replacement) && edit.clearReplacement
      ? Option.some(validation("--replacement and --clear-replacement cannot be combined."))
      : Option.none();

const deprecate = Effect.fn("DeprecatePublishedExtension.deprecate")(function* (
  edit: DeprecationEdit,
) {
  const ref = yield* Effect.fromResult(parseExtensionReference(edit.ref));
  const conflicting = rejectConflictingEdit(edit);
  if (Option.isSome(conflicting)) return yield* Effect.fail(conflicting.value);

  const { registry, lifecycle } = yield* selectedLifecycleRegistry("Deprecating an extension");
  const current = yield* lifecycle.getExtensionDeprecation(ref);
  const reason = Option.getOrUndefined(edit.reason) ?? current.deprecation?.reason;
  if (reason === undefined) {
    return yield* Effect.fail(
      validation("A deprecation reason is required.", [
        { description: "Supply --reason superseded, obsolete, unmaintained, or other." },
      ]),
    );
  }
  const suppliedMessage = Option.getOrUndefined(edit.message)?.trim();
  const message = edit.clearMessage
    ? null
    : suppliedMessage === undefined
      ? (current.deprecation?.message ?? null)
      : suppliedMessage.length === 0
        ? null
        : suppliedMessage;
  const replacement: DeprecationReplacementIntent = edit.clearReplacement
    ? { kind: "clear" }
    : Option.isSome(edit.replacement)
      ? { kind: "set", fqn: yield* Effect.fromResult(parseReplacementFqn(edit.replacement.value)) }
      : current.deprecation?.replacement === undefined
        ? { kind: "clear" }
        : current.deprecation.replacement.status === "available"
          ? { kind: "set", fqn: current.deprecation.replacement.fqn }
          : { kind: "preserve" };
  const hasReplacement = replacement.kind !== "clear";
  if (reason === "superseded" && !hasReplacement) {
    return yield* Effect.fail(
      validation("A superseded extension requires a replacement.", [
        { description: "Supply --replacement or retain the current replacement." },
      ]),
    );
  }
  if (reason === "obsolete" && hasReplacement) {
    return yield* Effect.fail(validation("An obsolete extension cannot name a replacement."));
  }
  if ((reason === "obsolete" || reason === "other") && message === null) {
    return yield* Effect.fail(
      validation(`A ${reason} deprecation requires notes.`, [{ description: "Supply --message." }]),
    );
  }
  return {
    registry,
    transition: yield* lifecycle.deprecateExtension(ref, {
      revision: current.revision,
      reason,
      message,
      replacement,
    }),
  };
});

const undeprecate = Effect.fn("DeprecatePublishedExtension.undeprecate")(function* (
  input: string,
) {
  const ref = yield* Effect.fromResult(parseExtensionReference(input));
  const { registry, lifecycle } = yield* selectedLifecycleRegistry("Undeprecating an extension");
  const current = yield* lifecycle.getExtensionDeprecation(ref);
  return {
    registry,
    transition: yield* lifecycle.undeprecateExtension(ref, current.revision),
  };
});

/**
 * Deprecate or restore a published extension against its current registry revision. Invalid
 * combinations of reason, replacement and notes fail validation. Concurrent registry changes
 * can prevent the write.
 *
 * @example
 * ```ts
 * import { DeprecatePublishedExtension } from "@agentxm/workspace-features/publishing"
 * const restore = DeprecatePublishedExtension.undeprecate("@owner/skills/review")
 * ```
 */
export const DeprecatePublishedExtension = { deprecate, undeprecate } as const;
