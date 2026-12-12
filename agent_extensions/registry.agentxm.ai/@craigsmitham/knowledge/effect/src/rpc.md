---
type: Checklist
title: RPC contracts and delivery
description: Check typed RPC calls for wire compatibility, middleware coverage, acknowledgement timing, and cancellation of streaming replies.
tags: [effect, effect-v4, rpc, rpcgroup, middleware, serialization, discard, acknowledgement, streaming, transport]
status: stable
sources:
  - id: group
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/rpc/RpcGroup.ts
    title: Effect 4.2.1 RPC group composition
  - id: sync
    resource: https://github.com/lucas-barake/effect-local/blob/4ad70672bb7e4d5199546b4f33845d3d5e8cca23/packages/local-rpc/src/SyncRpc.ts
    title: effect-local synchronization protocol
  - id: server
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/rpc/RpcServer.test.ts
    title: Effect 4.2.1 request decoding and server shutdown
  - id: client
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/rpc/RpcClient.ts
    title: Effect 4.2.1 client options and result types
  - id: delivery
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/rpc/RpcClient.test.ts
    title: Effect 4.2.1 acknowledgements, connection failure and stream cancellation
  - id: ipc
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/desktop/src/main/ipc-transport.test.ts
    title: opencode renderer reload and message port tests
  - id: wire
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/rpc/RpcSerialization.test.ts
    title: Effect 4.2.1 RPC framing tests
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# RPC contracts and delivery

`effect/rpc` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Give each procedure a unique tag in the composed `RpcGroup`. Share payload,
  success and error schemas with the client and distinguish a stream of values from a
  single collection.[^group][^sync]
- [ ] Check the order of `add` and `middleware` on an `RpcGroup`. In
  `group.middleware(auth).add(write)` the new procedure does not inherit `auth`. Add
  it first or protect it directly.[^group]
- [ ] Exercise the selected transport and serialization together. Check message
  boundaries, invalid payloads, malformed headers and a reply the server cannot
  encode.[^wire][^server]
- [ ] Keep declared handler failures distinguishable from middleware rejection,
  protocol failure and a broken connection. Decide which failures allow safe
  replay.[^client][^server]
- [ ] Check what `discard: true` acknowledges. It omits the handler result. A server
  can acknowledge at handler start. A strict JSON-RPC notification can finish on HTTP
  202. Await a post-commit reply or reconcile status when the write
  matters.[^client][^delivery]
- [ ] Bound buffering for a slow stream and test interruption with a chunk waiting
  for space. Other calls should still progress and a dropped chunk must receive no
  acknowledgement on protocols with acknowledgements.[^delivery]
- [ ] Close pending calls when their connection dies. Check that a late reply or a
  replaced client cannot settle a new call.[^delivery][^ipc]

For reconnect and frame buffering, see [Socket connections](sockets.md).

[^group]: [Effect 4.2.1 RPC group composition](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/rpc/RpcGroup.ts).

[^sync]: [effect-local synchronization protocol](https://github.com/lucas-barake/effect-local/blob/4ad70672bb7e4d5199546b4f33845d3d5e8cca23/packages/local-rpc/src/SyncRpc.ts).

[^server]: [Effect 4.2.1 request decoding and server shutdown](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/rpc/RpcServer.test.ts).

[^client]: [Effect 4.2.1 client options and result types](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/rpc/RpcClient.ts).

[^delivery]: [Effect 4.2.1 acknowledgements, connection failure and stream cancellation](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/rpc/RpcClient.test.ts).

[^ipc]: [opencode renderer reload and message port tests](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/desktop/src/main/ipc-transport.test.ts).

[^wire]: [Effect 4.2.1 RPC framing tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/rpc/RpcSerialization.test.ts).
