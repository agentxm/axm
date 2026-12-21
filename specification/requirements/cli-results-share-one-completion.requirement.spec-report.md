---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/results-share-one-completion.requirement.spec.md#result-lifecycle-and-exit-preserve-one-completion-decision"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Result, lifecycle and exit preserve one completion decision

## Statement

Every ordinary result shall expose its producer's operation mode and outcome independently of its command verdict, derive ok exactly from exit zero, preserve the same decision in lifecycle settlement, semantic telemetry, and process status, and emit one minified JSON document with a trailing newline without changing authored strings. Failures before operation start shall retain their classified process exit without inventing an operation completion.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

Producer-specific specifications own the decision; this boundary observes the real machine writer and operation transport, not an operating-system pipe.

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/results-share-one-completion`.

- [`cli/machine-progress-events-follow-the-lifecycle-schema`](<cli-machine-progress-events-follow-the-lifecycle-schema.requirement.spec-report.md>)

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in results-share-one-completion.test.ts](<../../apps/cli/src/cli-runtime/results-share-one-completion.test.ts>)

---

[View source](<../../specs/requirements/cli/results-share-one-completion.requirement.spec.md#result-lifecycle-and-exit-preserve-one-completion-decision>)
