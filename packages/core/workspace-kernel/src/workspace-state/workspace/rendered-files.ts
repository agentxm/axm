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

import {
  makeWorkspaceObservation,
  makeWorkspaceContentCalculation,
} from "../../operations/index.js";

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
  ).pipe(
    withWork(work, {
      attributes: { "axm.work.count": 1, "axm.work.bytes": Buffer.byteLength(content) },
    }),
  );
  return contentHash(content, calculate);
};

/** Output and evidence consumers select their inputs independently; the shared
 * default calculation owns the SHA-256 algorithm and its work attribution. */
const contentDigest = makeWorkspaceContentCalculation((input) => computeSourceHash(input));

/**
 * Create a hash reader for selected source text, sharing the calculation within a workspace
 * observation.
 */
export const makeSelectedSourceHash = (work: HashWork = "axm.hash.content") =>
  (work === "axm.hash.content"
    ? contentDigest
    : makeWorkspaceContentCalculation((input) => computeSourceHash(input, work))
  ).reader();
