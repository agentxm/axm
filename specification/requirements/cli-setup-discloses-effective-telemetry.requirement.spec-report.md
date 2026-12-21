---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/setup/discloses-effective-telemetry.requirement.spec.md#initialization-discloses-effective-telemetry-before-changes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Initialization discloses effective telemetry before changes

## Statement

Human initialization previews and final interactive confirmation shall disclose effective all, errors-only, or off telemetry before applying workspace changes, following existing environment precedence without persisting a separate consent setting.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/discloses-effective-telemetry`.

- [`system/security/telemetry-consent-and-precedence`](<system-security-telemetry-consent-and-precedence.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

The application preview runs against a real temporary workspace and the production confirmation adapter exposes its disclosure through the screen question seam.

## Verification

- [Platform checks in discloses-effective-telemetry.test.ts](<../../apps/cli/src/root/init/discloses-effective-telemetry.test.ts>)

---

[View source](<../../specs/requirements/cli/setup/discloses-effective-telemetry.requirement.spec.md#initialization-discloses-effective-telemetry-before-changes>)
