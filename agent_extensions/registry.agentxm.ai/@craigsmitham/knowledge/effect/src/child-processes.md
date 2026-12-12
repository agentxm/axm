---
type: Checklist
title: Child processes
description: Evaluate whether spawned programs have explicit inputs, bounded I/O, truthful exit reporting, and reliable termination.
tags: [effect, effect-v4, child-processes, process, streams, exit-status, interruption]
status: stable
sources:
  - id: effect-process
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/process/ChildProcess.ts
    title: Effect 4.2.1 ChildProcess
  - id: effect-handle
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/process/ChildProcessSpawner.ts
    title: Effect 4.2.1 handle and spawner contracts
  - id: effect-process-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/process/ChildProcessSpawnerTest.ts
    title: Effect 4.2.1 shared spawner tests
  - id: applied-hook
    resource: https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/packages/core/workspace-features/src/authoring/hooks/test-hook.ts
    title: AXM hook execution at b634b79 (Effect 4.2.1)
generated: { by: codex/gpt-6, at: 2026-12-12T03:21:33Z }
---

# Child processes

- [ ] Specify the executable and argument boundaries with `ChildProcess.make`.
  Check the working directory, inherited environment, and whether shell
  interpretation is intended.[^effect-process]
- [ ] Give the spawned handle a scope that outlives all its readers and writers.
  Verify scope closure releases the child after failure or interruption.
- [ ] Check which descriptors are inherited, piped, ignored, or supplied by
  number. Ensure the caller closes supplied numeric descriptors because the
  spawner leaves them open.[^effect-process]
- [ ] Finish piped stdin when input ends so a child waiting for EOF can proceed.
- [ ] Drain piped stdout and stderr concurrently while waiting for termination.
  Test enough output on either stream to fill a pipe.[^effect-process-tests]
- [ ] Bound captured output. On overflow, keep draining or terminate the child
  so the capture limit cannot stall it.[^applied-hook]
- [ ] Distinguish spawn failure, nonzero exit, and termination by signal.
  Inspect `handle.exitStatus` when callers need the code or
  signal.[^effect-handle]
- [ ] Test timeout and cancellation with a child that ignores the initial
  termination request. Verify the escalation policy and eventual cleanup.
- [ ] Keep spawner substitutes compatible with `ChildProcessSpawner.makeHandle`,
  including `exitStatus`. Exercise both normal and signaled exits.

## Resources

- [Effect 4.2.1 ChildProcess](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/process/ChildProcess.ts)
- [Effect 4.2.1 handle and spawner contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/process/ChildProcessSpawner.ts)
- [Effect 4.2.1 shared spawner tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/process/ChildProcessSpawnerTest.ts)
- [AXM hook execution at b634b79 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/packages/core/workspace-features/src/authoring/hooks/test-hook.ts)

See [Streams](streams.md) for backpressure and [Resource safety](resource-safety.md)
for scope ownership.

[^effect-process]: Effect 4.2.1 ChildProcess.

[^effect-handle]: Effect 4.2.1 handle and spawner contracts.

[^effect-process-tests]: Effect 4.2.1 shared spawner tests.

[^applied-hook]: AXM hook execution at b634b79 (Effect 4.2.1).
