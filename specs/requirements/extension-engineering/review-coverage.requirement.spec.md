---
type: requirement-spec
id: extension-engineering_review-coverage
verification:
  - name: "Repository checks in agent-extension-engineering-review-coverage.test.ts"
    source: ../../../scripts/agent-extension-engineering-review-coverage.test.ts
---

# Agent Extension Engineering reviews show the evidence behind their verdict

## Statement

Every Agent Extension Engineering review shall place a coverage checklist immediately below its verdict, pairing each applicable emoji with a text label and tying each material check to confirming evidence, a numbered finding, the evidence still needed, or a material activity outside scope.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

The reviewer can access the agent-extension-engineering skill and its engineering knowledge bundle.

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/review-coverage`.

## Evidence

Repository checks using static, review (per-change).

The sibling knowledge bundle supplies the report template. Static evidence checks its reader-facing example and status vocabulary. Host trials exercise the resulting reports.
