---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/new/creation-inputs-are-consistent.requirement.spec.md#creation-commands-share-their-discovery-summary-input"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creation commands share their discovery summary input

## Statement

All seven type-specific new commands shall expose one optional string --description, described as Short registry-facing summary shown in listings and search results. Only rules new shall accept --title.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/new/creation-inputs-are-consistent`.

## Evidence

Memory checks using contract (per-change).

## Verification

- [Memory checks in creation-inputs-are-consistent.test.ts](<../../apps/cli/src/root/shared/creation-inputs-are-consistent.test.ts>)

---

[View source](<../../specs/requirements/cli/new/creation-inputs-are-consistent.requirement.spec.md#creation-commands-share-their-discovery-summary-input>)
