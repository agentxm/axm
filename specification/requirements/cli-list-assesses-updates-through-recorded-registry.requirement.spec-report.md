---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/assesses-updates-through-recorded-registry.requirement.spec.md#update-listings-use-each-installations-recorded-registry"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update listings use each installation’s recorded Registry

## Statement

When listing outdated extensions, AXM shall assess installed extensions, including disabled installations, against their recorded Registry metadata using the same effective direct and Pack constraints, withdrawal rules and configured age policy as update, reporting newer selectable versions as available and newer matching releases withheld by age with their eligibility time, without acquiring content or mutating the workspace.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/assesses-updates-through-recorded-registry`.

- [`cli/update/advances-resolution-within-intent`](<cli-update-advances-resolution-within-intent.requirement.spec-report.md>)

- [`source-resolution/minimum-release-age-withholds-unaged-releases`](<source-resolution-minimum-release-age-withholds-unaged-releases.requirement.spec-report.md>)

## Evidence

Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.

Platform checks using example, decision-table (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.

## Verification

- [Acceptance platform checks in assesses-updates-through-recorded-registry.test.ts](<../../packages/core/workspace-features/src/inspection/extension-list/assesses-updates-through-recorded-registry.test.ts>)
- [Additional process checks in http-registry.e2e.test.ts](<../../apps/cli-e2e/src/http-registry.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/list/assesses-updates-through-recorded-registry.requirement.spec.md#update-listings-use-each-installations-recorded-registry>)
