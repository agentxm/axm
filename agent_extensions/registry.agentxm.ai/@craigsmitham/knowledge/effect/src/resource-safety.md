---
type: Checklist
title: Resource safety
description: Evaluate whether every acquired resource has one explicit owner and reliable cleanup under success, failure, and interruption.
tags: [effect, effect-v4, scope, acquire-release, acquire-use-release, finalizer, resource, interruption, cleanup, rcref, refresh]
status: stable
sources:
  - id: service
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/05_resources/10_acquire-release.ts
    title: Effect 4.2.1 layer-owned SMTP transport
  - id: subscription
    resource: https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/src/bus.ts
    title: opencode scoped event subscriptions at ea5c269 (Effect 4.1.0)
  - id: acquire
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts
    title: Effect 4.2.1 acquisition, release and scope contracts
  - id: tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts
    title: Effect 4.2.1 interruption and release tests
  - id: scope
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Scope.ts
    title: Effect 4.2.1 scope ownership and close strategies
  - id: scope-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Scope.test.ts
    title: Effect 4.2.1 finalizer ordering and defects
  - id: resource
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Resource.test.ts
    title: Effect 4.2.1 resource replacement and failure tests
  - id: borrow
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/RcRef.ts
    title: Effect 4.2.1 shared resource borrowing
generated: { by: codex/gpt-6, at: 2026-12-12T13:57:44Z }
---

# Resource safety

- [ ] Choose an owner that outlives every use. A
  [layer](services-and-layers.md) can own a shared client while a narrower
  scope owns each subscription or lease.[^service][^subscription]
- [ ] For a scoped resource, pair acquisition and cleanup with
  `Effect.acquireRelease`. Avoid an interruption gap between acquiring a handle
  and registering its finalizer.[^acquire]
- [ ] Protect partial acquisition. If a later setup step fails, previously
  acquired parts must still be released. The release callback runs only after
  successful acquisition, which is uninterruptible by default. Opt into
  interruptible acquisition only with cancellation-safe
  setup.[^acquire][^tests]
- [ ] Return results or a scoped operation. A live handle returned from
  `Effect.scoped` can already be closed. Leave borrowed scopes open and arrange
  closure of scopes you own.[^scope]
- [ ] Check cleanup dependencies. Scope finalizers normally run sequentially in
  reverse registration order. Use parallel finalization only for independent
  resources.[^scope-tests]
- [ ] Choose the release failure contract. A scoped finalizer has no typed
  error channel. Handle its failures explicitly, or use
  `Effect.acquireUseRelease` when the caller of a single operation must receive
  a typed release error.[^acquire]
- [ ] For a replaceable resource, verify whether existing users can tolerate
  release during refresh. `Resource.refresh` releases the old value on
  replacement. If borrowers need to keep it alive, consider `RcRef` or [keyed
  borrowing](keyed-resource-sharing.md).[^resource][^borrow]
- [ ] Keep asynchronous release inside the cleanup effect. Test normal
  completion, acquisition and use failures, defects and interruption. Assert
  which finalizers finish, how often, and what cause reaches the caller if
  cleanup also fails.[^tests][^scope-tests]

[^service]: [Effect 4.2.1 layer-owned SMTP transport](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/01_effect/05_resources/10_acquire-release.ts).
[^subscription]: [opencode scoped event subscriptions at ea5c269 (Effect 4.1.0)](https://github.com/anomalyco/opencode/blob/ea5c269094dd28e5269497f21c37d666747f0b41/packages/core/src/bus.ts).
[^acquire]: [Effect 4.2.1 acquisition, release and scope contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Effect.ts).
[^tests]: [Effect 4.2.1 interruption and release tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Effect.test.ts).
[^scope]: [Effect 4.2.1 scope ownership and close strategies](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Scope.ts).
[^scope-tests]: [Effect 4.2.1 finalizer ordering and defects](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Scope.test.ts).
[^resource]: [Effect 4.2.1 resource replacement and failure tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/Resource.test.ts).
[^borrow]: [Effect 4.2.1 shared resource borrowing](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/RcRef.ts).
