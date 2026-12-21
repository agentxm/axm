---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/authentication/settings-links-follow-the-selected-registry.requirement.spec.md#authentication-settings-links-follow-the-selected-registry"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Authentication settings links follow the selected Registry

## Statement

AXM shall derive authentication and trusted-publisher settings links from the selected Registry's paired web origin, keeping development and custom Registry recoveries on their own web surfaces.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/authentication/settings-links-follow-the-selected-registry`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in settings-links-follow-the-selected-registry.test.ts](<../../packages/supporting/registry-access/src/authentication/settings-links-follow-the-selected-registry.test.ts>)

---

[View source](<../../specs/requirements/cli/authentication/settings-links-follow-the-selected-registry.requirement.spec.md#authentication-settings-links-follow-the-selected-registry>)
