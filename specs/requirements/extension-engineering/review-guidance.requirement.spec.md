---
type: requirement-spec
id: extension-engineering_review-guidance
verification:
  - name: "Repository checks in agent-extension-engineering-review-guidance.test.ts"
    source: ../../../scripts/agent-extension-engineering-review-guidance.test.ts
---

# Agent Extension Engineering guides extension reviews across issues, improvements, and pruning

## Statement

Agent Extension Engineering shall guide reviewers to use applicable guides and patterns within the requested focus to identify grounded issues, improvements, and pruning opportunities where the agent can choose how to achieve the user's purpose with the evidence and authority available, retaining warranted constraints, identifying working behavior that shapes the proposed remedy or its verification, and leaving changes for the user's selection.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

The engineering pack's skill and knowledge bundle are available together.

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/review-guidance`.

## Evidence

Repository checks using static, review (per-change).

The authored skill and sibling knowledge bundle supply the review route and checklist. Host trials separately observe the resulting findings, scope, and selected edits.
