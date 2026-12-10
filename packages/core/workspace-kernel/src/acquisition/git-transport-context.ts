/**
 * The inherited Git transport context: the environment child Git processes
 * inherit, and the fingerprint that tells source reads under different
 * transport or credential contexts apart.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { withoutLocalGitEnvironment } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import { makeWorkspaceValueObservation } from "../operations/index.js";
import { createHash } from "node:crypto";

/** Transport context with repository selectors removed; fingerprint this same environment. */
export const inheritedGitEnvironment = () =>
  // eslint-disable-next-line no-restricted-properties -- This process adapter forwards inherited transport settings to child Git processes.
  withoutLocalGitEnvironment(process.env, { preserveCommandConfig: true });

/** Distinguish source reads under different inherited transport or credential contexts. */
const serializeTransport = () =>
  JSON.stringify(
    Object.entries(inheritedGitEnvironment()).sort(([left], [right]) => left.localeCompare(right)),
  );
const fingerprint = (serialized: string) => createHash("sha256").update(serialized).digest("hex");
export const gitTransportContextFingerprint = () => fingerprint(serializeTransport());

const transportFingerprint = makeWorkspaceValueObservation<string>("selected-live-input");

/** Re-read the inherited authority on demand. Only the same complete input can share a digest. */
export const selectedGitTransportFingerprint = Effect.suspend(() => {
  const input = serializeTransport();
  return transportFingerprint(
    input,
    Effect.sync(() => fingerprint(input)),
  );
});
