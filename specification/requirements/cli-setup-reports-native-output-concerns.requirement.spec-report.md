---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/setup/reports-native-output-concerns.requirement.spec.md#initialization-discloses-relevant-native-leftovers-before-approval-and-preserves-user-links"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Initialization discloses relevant native leftovers before approval and preserves user links

## Statement

Initialization shall report broken native links and same-name user collisions relevant to its proposed outputs before approval using lint's classifications, re-observe on apply, and preserve unowned links and their targets.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/reports-native-output-concerns`.

- [`cli/lint/reports-broken-native-output-links`](<cli-lint-reports-broken-native-output-links.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production setup observes real temporary project and user directories before and after preview and apply; the bundled skill install remains the application's separate boundary.

## Verification

- [Platform checks in reports-native-output-concerns.test.ts](<../../packages/core/workspace-features/src/configuration/setup/reports-native-output-concerns.test.ts>)

---

[View source](<../../specs/requirements/cli/setup/reports-native-output-concerns.requirement.spec.md#initialization-discloses-relevant-native-leftovers-before-approval-and-preserves-user-links>)
