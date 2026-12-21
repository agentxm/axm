---
type: requirement-spec
id: cli_install_installed-skills-follow-settlement
verification:
  - name: "Platform checks in installed-skills-follow-settlement.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/installed-skills-follow-settlement.test.ts
---

# Install observations follow committed fresh skill acquisitions

## Statement

An explicit skill install shall expose one neutral observation per freshly acquired skill only after committed settlement with usable native output; preview, unchanged reapplication, repair, rollback, cancellation, and bootstrap shall expose none.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/installed-skills-follow-settlement`.

- [`cli/install/apply-realizes-the-previewed-closure`](apply-realizes-the-previewed-closure.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
