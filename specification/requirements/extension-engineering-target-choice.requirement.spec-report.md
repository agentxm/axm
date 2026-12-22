---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-engineering/target-choice.requirement.spec.md#callers-can-select-the-intended-scope-of-an-ambiguous-extension-name"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Callers can select the intended scope of an ambiguous extension name

## Statement

When an extension name remains ambiguous, Agent Extension Engineering and AXM shall offer the qualified matches through a native picker or labeled text replies, put a context-supported recommendation first when one exists, offer the whole displayed set when the operation permits it, and resume the requested operation only after selection.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/target-choice`.

## Evidence

Repository checks using static, review (per-change).

The shared example exposes the text choices and their identities. Host trials separately exercise skill instructions, native input and continuation.

## Verification

- [Repository checks in extension-target-choice.test.ts](<../../scripts/extension-target-choice.test.ts>)

---

[View source](<../../specs/requirements/extension-engineering/target-choice.requirement.spec.md#callers-can-select-the-intended-scope-of-an-ambiguous-extension-name>)
