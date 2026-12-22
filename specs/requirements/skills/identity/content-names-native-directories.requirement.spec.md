---
type: requirement-spec
id: skills_identity_content-names-native-directories
verification:
  - name: "Memory checks in skill-directory-name.test.ts"
    source: ../../../../packages/core/extension-content/src/content/skill-directory-name.test.ts
---

# Skill content names its native directory independently of extension identity

## Statement

AXM shall use a skill's declared name unchanged as its native directory name when it is a safe portable path component, otherwise use the selected source or extension identity as a stable safe fallback, without rewriting skill content or deriving the name from an envelope's src directory.

## Applies to

**Targets:** [Extension Content](../../../../packages/core/extension-content/specs/extension-content.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Extension adoption](../../../axm.system.spec.md#extension-adoption)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `skills/identity/content-names-native-directories`.

## Evidence

Memory checks using decision-table (per-change).
