---
type: requirement-spec
id: cli_output-writes-await-acknowledgement
verification:
  - name: "Memory checks in output-writes-await-acknowledgement.test.ts"
    source: ../../../apps/cli/src/screen/output-writes-await-acknowledgement.test.ts
---

# Output writes await delivery acknowledgement

## Statement

The CLI shall await native output acknowledgement before reporting a write as delivered, preserve delivery failures as typed failures without exposing output content, and release per-write listeners on completion or interruption while preserving interruption.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/output-writes-await-acknowledgement`.

## Evidence

Memory checks using example (per-change).
