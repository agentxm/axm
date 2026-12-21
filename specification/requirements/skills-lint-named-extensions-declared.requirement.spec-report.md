---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/skills/lint/named-extensions-declared.requirement.spec.md#a-skill-names-another-extension-only-through-a-declared-relationship"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A skill names another extension only through a declared relationship

## Statement

When explicitly configured, AXM lint shall warn when a Skill's SKILL.md names a qualified extension identity other than its own that its manifest does not declare: a pack the manifest does not recommend, or any other extension when the manifest recommends no pack.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

Membership of a recommended pack is not checked, because the lint run may not include that pack's manifest.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `skills/lint/named-extensions-declared`.

- [`knowledge/agent-extension-engineering/src/patterns/neighboring-intent.md`](<../../knowledge/agent-extension-engineering/src/patterns/neighboring-intent.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in named-extensions-declared.test.ts](<../../packages/core/extension-content/src/lint/catalog/skill/named-extensions-declared.test.ts>)

---

[View source](<../../specs/requirements/skills/lint/named-extensions-declared.requirement.spec.md#a-skill-names-another-extension-only-through-a-declared-relationship>)
