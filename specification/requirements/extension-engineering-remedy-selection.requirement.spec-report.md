---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-engineering/remedy-selection.requirement.spec.md#callers-can-select-a-recommended-or-alternative-remedy-in-one-reply"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Callers can select a recommended or alternative remedy in one reply

## Statement

Agent Extension Engineering review guidance shall let the caller select the displayed recommendation by finding number or a particular displayed alternative by finding number and remedy letter.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

The caller has received a numbered finding with alternative remedies.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/remedy-selection`.

## Evidence

Repository checks using static, review (per-change).

The knowledge pattern demonstrates the two selections and their distinct effects. Actual interpretation in a host requires a trial.

## Verification

- [Repository checks in agent-extension-engineering-remedy-selection.test.ts](<../../scripts/agent-extension-engineering-remedy-selection.test.ts>)

---

[View source](<../../specs/requirements/extension-engineering/remedy-selection.requirement.spec.md#callers-can-select-a-recommended-or-alternative-remedy-in-one-reply>)
