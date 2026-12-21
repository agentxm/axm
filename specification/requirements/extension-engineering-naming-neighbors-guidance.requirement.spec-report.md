---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-engineering/naming-neighbors-guidance.requirement.spec.md#authors-learn-when-an-extension-may-name-another-extension"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Authors learn when an extension may name another extension

## Statement

The engineering pack shall guide authors to name another extension only through a relationship the manifests declare, and otherwise to draw the boundary by the work that differs, from the skill authoring, extension set, and README guides.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

The engineering skill and knowledge bundle are available together.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/naming-neighbors-guidance`.

## Evidence

Repository checks using static, review (per-change).

The shipped pattern holds the rule and the guides an author follows link to it. Reading those routes does not exercise host skill selection.

## Verification

- [Repository checks in agent-extension-engineering-naming-neighbors.test.ts](<../../scripts/agent-extension-engineering-naming-neighbors.test.ts>)

---

[View source](<../../specs/requirements/extension-engineering/naming-neighbors-guidance.requirement.spec.md#authors-learn-when-an-extension-may-name-another-extension>)
