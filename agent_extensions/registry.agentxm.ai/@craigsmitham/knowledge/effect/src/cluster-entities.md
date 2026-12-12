---
type: Checklist
title: Cluster entities
description: Review entity routing, activation state, mailbox pressure, and delivery guarantees when a runner changes or a request repeats.
tags: [effect, effect-v4, cluster, entity, sharding, persistence, mailbox, transaction, passivation]
status: stable
sources:
  - id: entity
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/cluster/Entity.ts
    title: Effect 4.2.1 entity protocols and handler options
  - id: counter
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/80_cluster/10_entities.ts
    title: Effect 4.2.1 counter activation and concurrent handlers
  - id: schema
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/cluster/ClusterSchema.ts
    title: Effect 4.2.1 persistence and transaction annotations
  - id: space
    resource: https://github.com/lucas-barake/effect-local/blob/4ad70672bb7e4d5199546b4f33845d3d5e8cca23/packages/local-rpc/src/SpaceEntity.ts
    title: effect-local volatile entity messages
  - id: storage
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cluster/MessageStorage.test.ts
    title: Effect 4.2.1 duplicate delivery and saved replies
  - id: test
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cluster/Entity.test.ts
    title: Effect 4.2.1 entity activation and failure isolation
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# Cluster entities

`effect/cluster` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Choose the entity type and ID so calls for the same state reach the same owner
  and unrelated state stays isolated. Keep the [RPC contract](rpc.md) consistent
  across runners.[^entity][^space]
- [ ] Treat in-memory state as local to one activation. Verify that resources close
  on passivation and rebuild any state that must survive a new
  owner.[^counter][^test]
- [ ] Size the mailbox for the load and define overload behavior. If handlers run
  concurrently or use `Rpc.fork`, check which state transitions still require
  serialization.[^entity][^counter]
- [ ] Choose persistence per operation. Mailbox requests are volatile by default.
  Persisting a message does not by itself persist the entity’s in-memory
  state.[^schema][^space]
- [ ] Check that the configured message storage implements transactions before
  relying on `WithTransaction`. Stream chunks can escape before rollback and a
  deferred reply can be saved after commit.[^schema]
- [ ] Make effects outside that transaction safe on redelivery. Verify the duplicate
  key, retained reply and behavior once deduplication history
  expires.[^schema][^storage]
- [ ] Use `Entity.makeTestClient` for isolated handlers. Exercise runner loss,
  in-flight requests and reassignment with the actual storage and routing layers when
  claiming recovery.[^test][^storage]

[^entity]: [Effect 4.2.1 entity protocols and handler options](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/cluster/Entity.ts).

[^counter]: [Effect 4.2.1 counter activation and concurrent handlers](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/80_cluster/10_entities.ts).

[^schema]: [Effect 4.2.1 persistence and transaction annotations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/cluster/ClusterSchema.ts).

[^space]: [effect-local volatile entity messages](https://github.com/lucas-barake/effect-local/blob/4ad70672bb7e4d5199546b4f33845d3d5e8cca23/packages/local-rpc/src/SpaceEntity.ts).

[^storage]: [Effect 4.2.1 duplicate delivery and saved replies](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cluster/MessageStorage.test.ts).

[^test]: [Effect 4.2.1 entity activation and failure isolation](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cluster/Entity.test.ts).
