---
type: requirement-spec
id: cli_list_assesses-updates-through-recorded-registry
verification:
  - name: "Acceptance platform checks in assesses-updates-through-recorded-registry.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/extension-list/assesses-updates-through-recorded-registry.test.ts
  - name: "Additional process checks in http-registry.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/http-registry.e2e.test.ts
---

# Update listings use each installation’s recorded Registry

## Statement

When listing outdated extensions, AXM shall assess installed extensions, including disabled installations, against their recorded Registry metadata using the same effective direct and Pack constraints, withdrawal rules and configured age policy as update, reporting newer selectable versions as available and newer matching releases withheld by age with their eligibility time, without acquiring content or mutating the workspace.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/assesses-updates-through-recorded-registry`.

- [`cli/update/advances-resolution-within-intent`](../update/advances-resolution-within-intent.requirement.spec.md)

- [`source-resolution/minimum-release-age-withholds-unaged-releases`](../../source-resolution/minimum-release-age-withholds-unaged-releases.requirement.spec.md)

## Evidence

Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.

Platform checks using example, decision-table (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
