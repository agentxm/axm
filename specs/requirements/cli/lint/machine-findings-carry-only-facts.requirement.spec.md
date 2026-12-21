---
type: requirement-spec
id: cli_lint_machine-findings-carry-only-facts
verification:
  - name: "Platform checks in machine-findings-carry-only-facts.test.ts"
    source: ../../../../apps/cli/src/root/lint/machine-findings-carry-only-facts.test.ts
---

# Machine lint output carries facts and no advice

## Statement

When lint runs in machine output mode, each reported finding shall carry only fact fields, and the run shall emit no advisory or suggestion content on any channel.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/machine-findings-carry-only-facts`.

- [`cli/lint/findings-name-the-violated-invariant`](findings-name-the-violated-invariant.requirement.spec.md)

## Evidence

Platform checks using contract (per-change).

Machine output mode and its channels are adapter concepts, so the lint adapter over a captured Output is the lowest layer that exercises both clauses; no process is needed to observe what it emitted.
