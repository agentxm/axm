---
type: requirement-spec
id: cli_authentication_settings-links-follow-the-selected-registry
verification:
  - name: "Memory checks in settings-links-follow-the-selected-registry.test.ts"
    source: ../../../../packages/supporting/registry-access/src/authentication/settings-links-follow-the-selected-registry.test.ts
---

# Authentication settings links follow the selected Registry

## Statement

AXM shall derive authentication and trusted-publisher settings links from the selected Registry's paired web origin, keeping development and custom Registry recoveries on their own web surfaces.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/authentication/settings-links-follow-the-selected-registry`.

## Evidence

Memory checks using example (per-change).
