---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/skills/identity/content-names-native-directories.requirement.spec.md#skill-content-names-its-native-directory-independently-of-extension-identity"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Skill content names its native directory independently of extension identity

## Statement

AXM shall use a skill's declared name unchanged as its native directory name when it is a safe portable path component, otherwise use the selected source or extension identity as a stable safe fallback, without rewriting skill content or deriving the name from an envelope's src directory.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `skills/identity/content-names-native-directories`.

## Evidence

Memory checks using decision-table (per-change).

## Verification

- [Memory checks in skill-directory-name.test.ts](<../../packages/core/extension-content/src/content/skill-directory-name.test.ts>)

---

[View source](<../../specs/requirements/skills/identity/content-names-native-directories.requirement.spec.md#skill-content-names-its-native-directory-independently-of-extension-identity>)
