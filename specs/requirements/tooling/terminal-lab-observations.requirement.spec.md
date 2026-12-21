---
type: requirement-spec
id: tooling_terminal-lab-observations
verification:
  - name: "Memory checks in observations.test.ts"
    source: ../../../apps/cli/src/test-support/lab/observations.test.ts
---

# Terminal inspections distinguish fixture evidence, visible silence and protected changes

## Statement

The lab shall distinguish a requested retry or transfer schedule from matching observed traffic, account for silence from launch through the first and last visible changes to exit, and report protected workspace differences by path and change kind without file contents.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Dependable change process](../../axm.system.spec.md#dependable-change-process)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `tooling/terminal-lab-observations`.

## Evidence

Memory checks using example (per-change).

Recorded requests, elapsed times and snapshots isolate the evidence rules from scheduling and terminal rendering. Process runs establish how the observations are gathered.
