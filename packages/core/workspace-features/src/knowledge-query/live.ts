/**
 * Environment-backed Layers for the knowledge-query feature. Only application
 * composition imports this module; feature logic keeps the `KnowledgeIndex`
 * requirement in its Effect environment.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import {
  KnowledgeIndex,
  makeKnowledgeIndexSnapshot,
  queryKnowledgeIndexResult,
} from "./knowledge-index.js";

/**
 * Build the in-memory index and check cursor age using the Effect clock. Provide this layer
 * when composing discovery. Invalid or stale cursors fail index queries and become
 * `cursor-expired` at the discovery boundary.
 *
 * @example
 * ```ts
 * import { KnowledgeIndexLive } from "@agentxm/workspace-features/knowledge-query/live"
 * import { KnowledgeDiscovery } from "@agentxm/workspace-features/knowledge-query"
 * import * as Effect from "effect/Effect"
 * const lookup = KnowledgeDiscovery.resolve({ input: "setup", fuzzy: true })
 * const indexed = lookup.pipe(Effect.provide(KnowledgeIndexLive))
 * ```
 */
export const KnowledgeIndexLive = Layer.succeed(KnowledgeIndex, {
  makeSnapshot: (bundles) => Effect.sync(() => makeKnowledgeIndexSnapshot(bundles)),
  query: (snapshot, query) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      return yield* Effect.fromResult(queryKnowledgeIndexResult(snapshot, query, now));
    }),
});
