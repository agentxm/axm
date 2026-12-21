---
type: requirement-spec
id: cli_operation-proposals-survive-settlement
verification:
  - name: "Acceptance memory checks in operation-proposals-survive-settlement.test.ts"
    source: ../../../apps/cli/src/operation-proposals-survive-settlement.test.ts
  - name: "Additional process checks in root-uninstall.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/root-uninstall.e2e.test.ts
---

# Automation can compare a candidate with the work it settled

## Statement

A plan result shall preserve each unit's reviewed proposal through settlement, count only affirmative proposals as changes in preview, and report only surviving commits as applied in both the machine result and completion telemetry.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Safe repetition](../../axm.system.spec.md#safe-repetition)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/operation-proposals-survive-settlement`.

## Evidence

Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.

Memory checks using contract (per-change).

The plan executor runs instrumented steps and the machine and telemetry adapters consume its actual result without a terminal or filesystem.
