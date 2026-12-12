---
type: Checklist
title: Persisted queues
description: Check duplicate offers, redelivery, attempt limits, and recovery of jobs left waiting after a worker fails.
tags: [effect, effect-v4, persistence, persistedqueue, durablequeue, idempotency, deduplication, retries, dead-letter, redelivery]
status: stable
sources:
  - id: queue
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/persistence/PersistedQueue.ts
    title: Effect 4.2.1 offer policy, attempts and store semantics
  - id: tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/persistence/PersistedQueueTest.ts
    title: Effect 4.2.1 queue store contract tests
  - id: workflow
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workflow/DurableQueue.ts
    title: Effect 4.2.1 workflow handoff and dead letters
  - id: cf
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/platform/cloudflare/src/CloudflarePersistedQueue.ts
    title: Effect 4.2.1 experimental Cloudflare lease and cleanup behavior
  - id: leases
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/platform/cloudflare/test/CloudflarePersistedQueue.test.ts
    title: Effect 4.2.1 Durable Object lease tests
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# Persisted queues

`effect/persistence` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Choose a queue name and schema compatible with work still stored at deployment.
  An undecodable item is marked failed immediately. `take` moves on without returning
  the decode error.[^queue][^tests]
- [ ] Agree on custom IDs across producers. The default `untilRemoved` reserves the
  ID through completion until removal. A later `untilExecuted` offer can reopen a
  completed or terminally failed ID even if another producer used the
  default.[^queue]
- [ ] Distinguish an initial delivery delay from the retry schedule. A duplicate
  pending offer cannot reschedule the original. An infinite delay returns the ID
  without storing work.[^queue][^tests]
- [ ] Check idempotency if a worker dies between committing a write and acknowledging
  the job. Keep completion inside the processing scope so an early success cannot
  acknowledge unfinished work.[^queue]
- [ ] Test handler failure, interruption and worker loss separately. An
  interruption-only exit refunds the attempt. An expired lease after a crash can
  still consume one, as on the experimental Cloudflare adapter.[^queue][^cf][^leases]
- [ ] Provide a recovery path for exhausted jobs. A dead-lettered `DurableQueue` item
  can leave its [workflow](durable-workflows.md) suspended even after
  replay.[^workflow]
- [ ] Align retention with the deduplication window. Confirm the store supports
  cleanup before relying on `PersistedQueue.layerCleanup`. The Cloudflare queue
  namespace cannot enumerate its objects.[^queue][^cf]

For coordination within one process, see [Async coordination](async-coordination.md).

[^queue]: [Effect 4.2.1 offer policy, attempts and store semantics](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/persistence/PersistedQueue.ts).

[^tests]: [Effect 4.2.1 queue store contract tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/persistence/PersistedQueueTest.ts).

[^workflow]: [Effect 4.2.1 workflow handoff and dead letters](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/workflow/DurableQueue.ts).

[^cf]: [Effect 4.2.1 experimental Cloudflare lease and cleanup behavior](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/platform/cloudflare/src/CloudflarePersistedQueue.ts).

[^leases]: [Effect 4.2.1 Durable Object lease tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/platform/cloudflare/test/CloudflarePersistedQueue.test.ts).
