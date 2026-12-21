---
type: requirement-spec
id: tooling_terminal-lab-live-scenarios
verification:
  - name: "Process checks in terminal-lab.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/terminal-lab.e2e.test.ts
---

# The terminal lab runs the source CLI in disposable projects through exit

## Statement

Named live scenarios shall run the source CLI with isolated project and home state, preserve direct output channels and command outcomes, deliver scripted Ctrl+C as a signal during work or a key to a raw prompt, distinguish completed inspection from failed input or capture, and release temporary resources after success, failure or interruption. Recovery shall reuse the affected project only on explicit selection.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

## Supports

- [Dependable change process](../../axm.system.spec.md#dependable-change-process)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `tooling/terminal-lab-live-scenarios`.

- [`tooling/terminal-lab-observations`](terminal-lab-observations.requirement.spec.md)

## Evidence

Process checks using example (per-change).

The lab itself runs from source. Child stream routing, real registry traffic, signals, terminal input and cleanup require separate processes and native files.
