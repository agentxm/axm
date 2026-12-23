---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/check/includes-required-contributors.requirement.spec.md#selected-checks-include-their-required-contributors"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Selected checks include their required contributors

## Statement

A selected local check shall include declared pack members and contributors connected through shared semantic output or a shared extension, preserve their inclusion reasons, retain incomplete membership evidence, and exclude unrelated subjects.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/includes-required-contributors`.

## Evidence

Memory checks using example (per-change).

Scope expansion consumes authoritative graph and contributor observations; native ownership resolution and discovery completeness require separate platform evidence.

## Verification

- [Memory checks in includes-required-contributors.test.ts](<../../packages/core/workspace-features/src/inspection/check/includes-required-contributors.test.ts>)

---

[View source](<../../specs/requirements/cli/check/includes-required-contributors.requirement.spec.md#selected-checks-include-their-required-contributors>)
