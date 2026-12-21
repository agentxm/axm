---
type: requirement-spec
id: cli_results-share-one-completion
verification:
  - name: "Memory checks in results-share-one-completion.test.ts"
    source: ../../../apps/cli/src/cli-runtime/results-share-one-completion.test.ts
---

# Result, lifecycle and exit preserve one completion decision

## Statement

Every ordinary result shall expose its producer's operation mode and outcome independently of its command verdict, derive ok exactly from exit zero, preserve the same decision in lifecycle settlement, semantic telemetry, and process status, and emit one minified JSON document with a trailing newline without changing authored strings. Failures before operation start shall retain their classified process exit without inventing an operation completion.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

Producer-specific specifications own the decision; this boundary observes the real machine writer and operation transport, not an operating-system pipe.

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/results-share-one-completion`.

- [`cli/machine-progress-events-follow-the-lifecycle-schema`](machine-progress-events-follow-the-lifecycle-schema.requirement.spec.md)

## Evidence

Memory checks using contract, example (per-change).
