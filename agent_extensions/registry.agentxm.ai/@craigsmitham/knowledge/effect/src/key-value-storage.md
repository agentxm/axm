---
type: Checklist
title: Key-value storage
description: Check missing keys, incompatible records, concurrent updates, and expiration when values survive a process restart.
tags: [effect, effect-v4, persistence, keyvaluestore, schema, primarykey, ttl, getmany, storage]
status: stable
sources:
  - id: kv
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/persistence/KeyValueStore.ts
    title: Effect 4.2.1 raw and schema-aware stores
  - id: keys
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/persistence/KeyValueStoreTest.ts
    title: Effect 4.2.1 prefix isolation tests
  - id: shard
    resource: https://github.com/tim-smart/dfx/blob/309ef0887a59214aef1d5478a179bbcf84447c0b/src/DiscordGateway/Shard/StateStore.ts
    title: dfx shard identity in stored keys
  - id: store
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/persistence/Persistence.ts
    title: Effect 4.2.1 typed exits and backing store operations
  - id: backend
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/cloudflare/src/AI/DurableObjectChatPersistence.ts
    title: Alchemy positional reads and backend TTL handling
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# Key-value storage

`effect/persistence` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Include every identity component in the stored key. Test overlapping namespaces
  when clearing a prefix so removing one owner’s data leaves its neighbors
  intact.[^kv][^keys][^shard]
- [ ] Distinguish a missing raw `KeyValueStore` entry (`undefined`) from an empty
  string and a storage error. A `toSchemaStore` read returns an `Option` and can also
  fail decoding.[^kv]
- [ ] Test round trips of the chosen representation on the real adapter. A
  string-only store can interpret valid base64 text differently from an in-memory
  store when reading bytes.[^kv]
- [ ] Check whether competing updates can overwrite one another. The default `modify`
  reads then writes an existing value. Use a backend operation with the needed
  atomicity for contended state.[^kv]
- [ ] For `Persistence` backing stores, preserve input order, duplicates and missing
  positions in `getMany`. A correct response length alone cannot prevent values being
  assigned to the wrong keys.[^store][^backend]
- [ ] Exercise old or corrupt stored `Exit` values. With the standard backing
  adapter, `get` can fail decoding while `getMany` reports a miss and schedules
  removal of the bad entry.[^store]
- [ ] Verify that the backend honors the time to live for both individual and batch
  writes. A nonpositive duration skips a new write and can leave an older value in
  place.[^store][^backend]

For deciding what to reuse and when to invalidate it, see [Request batching and cache](request-batching-and-cache.md).

[^kv]: [Effect 4.2.1 raw and schema-aware stores](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/persistence/KeyValueStore.ts).

[^keys]: [Effect 4.2.1 prefix isolation tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/persistence/KeyValueStoreTest.ts).

[^shard]: [dfx shard identity in stored keys](https://github.com/tim-smart/dfx/blob/309ef0887a59214aef1d5478a179bbcf84447c0b/src/DiscordGateway/Shard/StateStore.ts).

[^store]: [Effect 4.2.1 typed exits and backing store operations](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/persistence/Persistence.ts).

[^backend]: [Alchemy positional reads and backend TTL handling](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/cloudflare/src/AI/DurableObjectChatPersistence.ts).
