import { withWork } from "@agentxm/host-primitives/work-observation";
/**
 * Rendered files tracking utilities for extension-managed output files.
 *
 * Provides hashing for extension-managed output files.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as crypto from "node:crypto";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import {
  SourceHashSchema,
  type SourceHash,
} from "@agentxm/extension-model/unstable/sources/source-hash";

import { makeWorkspaceObservation, makeWorkspaceValueReaders } from "../../operations/index.js";

const contentHash = makeWorkspaceObservation<SourceHash, never>("documents");
const decodeSourceHash = Schema.decodeUnknownSync(SourceHashSchema);

type HashWork =
  | "axm.hash.content"
  | "axm.hash.desired-state"
  | "axm.hash.targeted-update"
  | "axm.hash.instruction-witness";
/**
 * Compute a SHA-256 hash of arbitrary content.
 *
 * Callers determine what to hash — this function accepts any string content
 * and returns a branded SourceHash.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const computeSourceHash = (
  content: string,
  work: HashWork = "axm.hash.content",
): Effect.Effect<SourceHash> => {
  const calculate = Effect.sync(() =>
    decodeSourceHash(crypto.createHash("sha256").update(content).digest("hex")),
  ).pipe((effect) =>
    withWork(work, effect, {
      attributes: { "axm.work.count": 1, "axm.work.bytes": Buffer.byteLength(content) },
    }),
  );
  return contentHash(content, calculate);
};

// Each source keeps its own last selection. All these readers apply the same
// SHA-256 function, so identical selected bytes have one answer per execution.
const sourceHashReader = makeWorkspaceValueReaders<SourceHash>("selected-content");

/** Keep one exact selected input and its digest for this consumer under the
 * bound workspace authority. Physical reads and foreign ports remain independent. */
export const makeSelectedSourceHash = (work: HashWork = "axm.hash.content") => {
  const selected = sourceHashReader();
  return (content: string, source?: string) =>
    selected(content, computeSourceHash(content, work), source);
};
