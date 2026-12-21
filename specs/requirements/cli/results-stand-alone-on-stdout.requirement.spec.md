---
type: requirement-spec
id: cli_results-stand-alone-on-stdout
verification:
  - name: "Memory checks in results-stand-alone-on-stdout.test.ts"
    source: ../../../apps/cli/src/screen/results-stand-alone-on-stdout.test.ts
---

# A captured result remains useful without the interactive transcript

## Statement

When AXM produces a primary human result, stdout shall contain that result's selected facts, findings, disposition and recovery without depending on activity or diagnostic context on stderr, including previews and unsuccessful assessments.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/results-stand-alone-on-stdout`.

- [`cli/non-success-results-name-a-fitting-recovery`](non-success-results-name-a-fitting-recovery.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
