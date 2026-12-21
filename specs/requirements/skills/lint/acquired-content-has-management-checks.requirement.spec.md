---
type: requirement-spec
id: skills_lint_acquired-content-has-management-checks
verification:
  - name: "Memory checks in acquired-skills-have-management-checks.test.ts"
    source: ../../../../packages/core/extension-content/src/lint/acquired-skills-have-management-checks.test.ts
---

# Skill conformance is explicit regardless of authorship

## Statement

When checking a Skill, AXM shall validate its management obligations regardless of authorship without emitting content-conformance findings unless explicitly configured; neither check shall modify the content.

## Applies to

**Targets:** [Extension Content](../../../../packages/core/extension-content/specs/extension-content.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `skills/lint/acquired-content-has-management-checks`.

## Evidence

Memory checks using example (per-change).
