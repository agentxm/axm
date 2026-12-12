---
type: Checklist
title: Socket connections
description: Review WebSocket reconnects, stalled writes, frame buffering, and termination of a pull-based socket.
tags: [effect, effect-v4, socket, websocket, reader, writer, reconnect, backpressure, frames]
status: stable
sources:
  - id: socket
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/socket/Socket.ts
    title: Effect 4.2.1 scoped socket readers, writers and WebSocket adapters
  - id: tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/socket/Socket.test.ts
    title: Effect 4.2.1 frame decoding, buffering and write failures
  - id: gateway
    resource: https://github.com/tim-smart/dfx/blob/309ef0887a59214aef1d5478a179bbcf84447c0b/src/DiscordGateway/DiscordWS.ts
    title: dfx gateway connection attempts
  - id: pool
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/ai/src/route/transport/websocket-pool.ts
    title: opencode session ownership and fallback
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# Socket connections

`effect/socket` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Scope each `socket.reader` acquisition to one connection. Perform the handshake
  before pulling application data and repeat it on reconnect.[^socket][^gateway]
- [ ] Give writes a shutdown path. A writer can outlive a connection and suspend
  while disconnected. Check terminal failure separately from a reconnectable
  gap.[^socket][^tests]
- [ ] Preserve frame boundaries within a pulled batch. For text spanning binary
  frames, use a streaming decoder such as `Socket.readerString` and check a split
  multibyte character.[^socket][^tests]
- [ ] Bound unread WebSocket data for the actual adapter. A pausable socket throttles
  at its high water mark. Browsers buffer without limit by default. With a bound, the
  overflow frame still reaches the reader before failure, so check frame size
  too.[^socket]
- [ ] At the raw pull boundary even clean closure fails with `SocketError`. Classify
  its reason before deciding to end normally, reconnect or surface a
  failure.[^socket]
- [ ] Separate connection attempts and sessions. Drop obsolete replies and retry an
  uncertain send only when duplicate delivery is safe.[^gateway][^pool]
- [ ] Exercise a blocked read during shutdown, a failed write, slow consumption and
  disposal of an idle connection. Verify that closing the owner releases every
  waiter.[^tests][^pool]

[^socket]: [Effect 4.2.1 scoped socket readers, writers and WebSocket adapters](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/socket/Socket.ts).

[^tests]: [Effect 4.2.1 frame decoding, buffering and write failures](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/socket/Socket.test.ts).

[^gateway]: [dfx gateway connection attempts](https://github.com/tim-smart/dfx/blob/309ef0887a59214aef1d5478a179bbcf84447c0b/src/DiscordGateway/DiscordWS.ts).

[^pool]: [opencode session ownership and fallback](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/ai/src/route/transport/websocket-pool.ts).
