---
okf_version: "0.2"
---

# Effect

Use these 38 checklists to design, implement, maintain or review Effect v4
TypeScript. Choose the decision at hand. For example, check [HTTP API](http-api.md)
for a route’s contract and [HTTP server lifetimes](http-server.md) for a response
stream that outlives its handler.

During review, point to code, a test, configuration or a design decision for
each applicable check. Record bounded exceptions and leave unsupported checks
open. During implementation, use the same checks to anticipate failure cases.
The items can be assessed independently.

**Supported baseline** — Effect 4.2.1 through the rest of 4.x, reviewed against
[4.2.1](https://github.com/Effect-TS/effect/tree/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b).
Match companion versions to core. Check the installed version before relying on
an API marked `@stability unstable` (can break in minor releases) or
`@stability experimental` (can break in patches). See the
[upstream migration guide](https://github.com/Effect-TS/effect/blob/effect%404.2.1/MIGRATION.md)
and [review history](log.md) for version differences. Effect v3 is outside
this bundle’s scope.

## Model data

- [Schema boundaries](schema-boundaries.md) — Evaluate whether external
  representations cross one explicit, validated boundary into trusted domain values.
- [Branded types](branded-types.md) — Evaluate whether meaningful scalar identities
  and refinements prevent invalid substitution without weakening boundary
  validation.
- [Option](option.md) — Evaluate whether meaningful absence is modeled explicitly
  and translated cleanly at nullable boundaries.
- [Collections](collections.md) — Evaluate whether collection representation and
  operations preserve identity, cardinality, ordering, and safety.
- [Date and time](date-and-time.md) — Evaluate whether instants, calendar values,
  durations, time zones, and current time have explicit owners.
- [Optics](optics.md) — Evaluate whether reusable immutable focus operations are
  lawful, appropriately strong, and clearer than direct updates.

## Model failure

- [Error modeling](error-modeling.md) — Evaluate whether expected failures, defects,
  interruption, recovery, and retry remain distinct and truthful.
- [Wrapping foreign APIs](wrapping.md) — Evaluate whether synchronous, Promise, and
  callback APIs become truthful, cancellable, resource-safe Effect boundaries.

## Structure the application

- [Module APIs and exports](module-apis.md) — Evaluate whether callers can discover,
  compose, and safely depend on a reusable Effect module's public API.
- [Services and layers](services-and-layers.md) — Evaluate whether capabilities,
  implementations, dependency graphs, lifetimes, and runtime boundaries remain
  explicit and replaceable.
- [Config](config.md) — Evaluate whether configuration is typed, validated,
  secret-safe, centralized, and replaceable in tests.

## Own lifetimes and concurrency

- [Resource safety](resource-safety.md) — Evaluate whether every acquired resource
  has one explicit owner and reliable cleanup under success, failure, and
  interruption.
- [Structured concurrency](structured-concurrency.md) — Evaluate whether every child
  fiber has an owner, bounded policy, observable failure, and deterministic
  shutdown.
- [Iteration](iteration.md) — Evaluate whether traversal, repetition, polling,
  retry, result shape, and concurrency match the operation's semantics.
- [Async coordination](async-coordination.md) — Evaluate whether the coordination
  primitive matches the state, signaling, backpressure, exclusivity, and atomicity
  required.
- [Streams](streams.md) — Evaluate whether a zero-to-many workflow has truthful
  production, backpressure, concurrency, lifetime, and consumption semantics.
- [Keyed resource sharing](keyed-resource-sharing.md) — Evaluate whether live
  resources shared by key have complete identity, scoped borrowing, bounded
  retention, and safe release.

## Share and store data

- [Request batching and cache](request-batching-and-cache.md) — Evaluate whether
  request coalescing and value reuse have complete identity, bounded lifetime,
  failure, and invalidation policies.
- [Atoms and invalidation](reactivity.md) — Check stale reactive reads, registry
  isolation, subscription cleanup, and hydration when using Effect atoms.
- [Key-value storage](key-value-storage.md) — Check missing keys, incompatible
  records, concurrent updates, and expiration when values survive a process restart.
- [SQL](sql.md) — Evaluate whether database access has explicit client, schema,
  statement, transaction, retry, telemetry, and testing boundaries.

## Deliver and recover work

- [Persisted queues](persisted-queues.md) — Check duplicate offers, redelivery,
  attempt limits, and recovery of jobs left waiting after a worker fails.
- [Durable workflows](durable-workflows.md) — Check whether workflow execution IDs,
  activity retries, durable waits, and compensation remain correct after suspension
  or replay.
- [Cluster entities](cluster-entities.md) — Review entity routing, activation state,
  mailbox pressure, and delivery guarantees when a runner changes or a request
  repeats.

## Build commands and handle files

- [CLI](cli.md) — Evaluate whether commands parse input consistently, work
  unattended, and expose predictable output and exit behavior.
- [Child processes](child-processes.md) — Evaluate whether spawned programs have
  explicit inputs, bounded I/O, truthful exit reporting, and reliable termination.
- [Filesystem](filesystem.md) — Evaluate whether file and path operations are
  portable, typed, containment-safe, resource-safe, and replaceable in tests.

## Serve and call APIs

- [HTTP API](http-api.md) — Evaluate whether one schema-first HTTP contract governs
  endpoints, validation, errors, middleware, documentation, and clients.
- [HTTP server lifetimes](http-server.md) — Check router isolation, response
  middleware, body limits, and request cleanup on disconnect or shutdown.
- [HTTP client](http-client.md) — Evaluate whether outbound HTTP has an injectable
  client, complete policy, typed failure distinctions, schema decoding, and safe
  retry.
- [Socket connections](sockets.md) — Review WebSocket reconnects, stalled writes,
  frame buffering, and termination of a pull-based socket.
- [RPC contracts and delivery](rpc.md) — Check typed RPC calls for wire
  compatibility, middleware coverage, acknowledgement timing, and cancellation of
  streaming replies.
- [Cloudflare Workers](cloudflare-workers.md) — Evaluate whether Effect services,
  scopes, background work, bindings, and state align with the Workers request and
  isolate model.

## Connect models and tools

- [Language models and tools](language-models.md) — Review structured output, tool
  execution and approval, and interrupted streams in an Effect AI conversation.
- [Agent Skills](agent-skills.md) — Evaluate whether Effect preserves skill content,
  enforces the intended validation policy, and serves the correct files over MCP.
- [MCP servers](mcp-servers.md) — Evaluate whether Effect MCP tools advertise
  accurate contracts, isolate calls, and return compatible results to each client.

## Operate and verify

- [Observability](observability.md) — Evaluate whether logs, traces, and metrics
  answer operational questions with coherent context, bounded cardinality, and safe
  lifecycle.
- [Testing](testing.md) — Evaluate whether Effect programs are tested
  deterministically through public services, controlled runtime inputs, and complete
  lifetime behavior.

## Scope and inclusion

Include a check for a consequential, recurring Effect decision when source
evidence supports it and the reader can judge it independently. Extend the
topic that owns the decision and link to it elsewhere. Add a topic only for a
distinct reader need and failure mode that supports five to ten checks.
Keep API inventories, examples and procedures in linked resources. Leave
application policy, deployment choices and repository layout to their owners.

## Maintaining this bundle

Before revising a topic, compare released public contracts, implementation
and tests with representative v4 applications or libraries. Check the exact
behavior before replacing a source pin. Record the role, declared version
and commit of applied references in the [update log](log.md), along with
baseline changes, material corrections and reasons for new topics.
Revisit exclusions when new evidence changes the reader need.

These checks have been reviewed against source. Field validation would
require comparing actual reviews for missed defects, agreement, time,
selection errors and unsupported completion. Revisit a check if behavior
changes, readers misinterpret it or automation prevents the omission more
reliably. The package owner maintains the topic boundaries and evidence.
