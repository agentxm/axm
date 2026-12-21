---
type: requirement-spec
id: cli_output_reference-size-budgets
quality_attributes: [performance]
verification:
  - name: "Memory checks in output-reference-budgets.test.ts"
    source: ../../../../apps/cli/src/output-reference-budgets.test.ts
---

# Complete ordinary results fit bounded reference profiles

## Statement

Without truncating result facts, AXM shall keep the fixed representation profiles for one ownership answer within 16 KiB, thirty ownership answers within 128 KiB, thirty inventory entries within 64 KiB, fifty restoration units within 256 KiB, three publication candidates and one hundred paths within 64 KiB, and human schema outlines and field explanations within 8 KiB and 4 KiB respectively.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

The fixed fixtures use two native locations and forty declared readers per subject, up to three retention reasons, names below forty characters and paths below one hundred sixty characters.

This memory boundary measures real encoder and Output output for declared representation fixtures; producer correctness, built-process behavior, before/after timing and agent task outcomes have separate evidence.

Complete authored content, full schemas, arbitrary explicit selections and exact archive paths are not runtime truncation limits.

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/output/reference-size-budgets`.

- [`workspace/native-documents/share-complete-evidence`](../../workspace/native-documents/share-complete-evidence.requirement.spec.md)

## Evidence

Memory checks using benchmark, contract (per-change).
