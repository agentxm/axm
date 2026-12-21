---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/skills/lint/acquired-content-has-management-checks.requirement.spec.md#skill-conformance-is-explicit-regardless-of-authorship"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Skill conformance is explicit regardless of authorship

## Statement

When checking a Skill, AXM shall validate its management obligations regardless of authorship without emitting content-conformance findings unless explicitly configured; neither check shall modify the content.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `skills/lint/acquired-content-has-management-checks`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in acquired-skills-have-management-checks.test.ts](<../../packages/core/extension-content/src/lint/acquired-skills-have-management-checks.test.ts>)

---

[View source](<../../specs/requirements/skills/lint/acquired-content-has-management-checks.requirement.spec.md#skill-conformance-is-explicit-regardless-of-authorship>)
