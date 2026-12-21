---
type: requirement-spec
id: extension-engineering_naming-neighbors-guidance
verification:
  - name: "Repository checks in agent-extension-engineering-naming-neighbors.test.ts"
    source: ../../../scripts/agent-extension-engineering-naming-neighbors.test.ts
---

# Authors learn when an extension may name another extension

## Statement

The engineering pack shall guide authors to name another extension only through a relationship the manifests declare, and otherwise to draw the boundary by the work that differs, from the skill authoring, extension set, and README guides.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

The engineering skill and knowledge bundle are available together.

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/naming-neighbors-guidance`.

## Evidence

Repository checks using static, review (per-change).

The shipped pattern holds the rule and the guides an author follows link to it. Reading those routes does not exercise host skill selection.
