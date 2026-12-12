---
type: Checklist
title: Child processes
description: Evaluate whether spawned programs have explicit inputs, bounded I/O, truthful exit reporting, and reliable termination.
tags: [effect, effect-v4, child-processes, process, streams, exit-status, interruption, subprocess, shell, pipelines, timeout]
status: stable
sources:
  - id: effect-process
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/process/ChildProcess.ts
    title: Effect 4.2.1 ChildProcess
  - id: effect-process-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/process/ChildProcessSpawnerTest.ts
    title: Effect 4.2.1 shared spawner tests
  - id: effect-node-process
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/platform/node-shared/src/NodeChildProcessSpawner.ts
    title: Effect 4.2.1 Node spawner and proxy limits
  - id: applied-hook
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/workspace-features/src/authoring/hooks/test-hook.ts
    title: AXM bounded hook execution at 3ba5726 (Effect 4.2.1)
  - id: effect-handle
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/process/ChildProcessSpawner.ts
    title: Effect 4.2.1 handle and spawner contracts
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# Child processes

- [ ] Pass separate arguments to `ChildProcess.make` for direct execution.
  Shell mode takes a script and rejects a separate argument list. Check the
  working directory and environment. Supplying `env` replaces inherited values
  such as `PATH` unless `extendEnv: true`.[^effect-process]
- [ ] Keep the handle's scope open through the last reader and writer. Verify
  scope closure releases the child on failure and interruption.[^effect-process-tests]
- [ ] Decide which descriptors to inherit, pipe or ignore. Check the spawner
  accepts numeric descriptors before passing them. The caller owns their
  closure.[^effect-process][^effect-node-process]
- [ ] Finish piped stdin when input ends. If `endOnDone` is disabled, verify
  how a child waiting for EOF can proceed.[^effect-process]
- [ ] Drain piped stdout and stderr concurrently while waiting on a handle.
  A sink on a single command runs as its stream is consumed. Test a full pipe
  and unforwarded output from earlier pipeline stages.[^effect-process][^effect-process-tests]
- [ ] Bound captured output. On overflow, keep draining or terminate the child
  so the capture limit cannot stall it.[^applied-hook]
- [ ] Distinguish spawn failure, nonzero exit and termination by signal.
  A nonzero `exitCode` can be a successful Effect result. Inspect
  `handle.exitStatus` for `Exited` or `Signaled`.[^effect-handle][^effect-node-process]
- [ ] Test timeout and cancellation with a child that ignores the initial
  signal. Set `forceKillAfter` if escalation is needed and verify descendant
  cleanup on the target platform.[^effect-process][^effect-process-tests]
- [ ] Keep spawner substitutes compatible with `ChildProcessSpawner.makeHandle`,
  including `exitStatus`. Exercise both normal and signaled exits.[^effect-handle]

See [Streams](streams.md) for backpressure and [Resource safety](resource-safety.md)
for scope ownership.

[^effect-process]: [Effect 4.2.1 ChildProcess](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/process/ChildProcess.ts).

[^effect-process-tests]: [Effect 4.2.1 shared spawner tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/process/ChildProcessSpawnerTest.ts).

[^effect-node-process]: [Effect 4.2.1 Node spawner and proxy limits](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/platform/node-shared/src/NodeChildProcessSpawner.ts).

[^applied-hook]: [AXM bounded hook execution at 3ba5726 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/workspace-features/src/authoring/hooks/test-hook.ts).

[^effect-handle]: [Effect 4.2.1 handle and spawner contracts](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/process/ChildProcessSpawner.ts).
