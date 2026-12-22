---
type: requirement-spec
id: cli_registry-management-preserves-authentication-failures
verification:
  - name: "Platform checks in registry-management-preserves-authentication-failures.test.ts"
    source: ../../../packages/core/workspace-features/src/publishing/lifecycle/registry-management-preserves-authentication-failures.test.ts
---

# Registry management preserves authentication failures without reporting success

## Statement

When a Registry lifecycle or visibility command receives an authentication rejection, AXM shall preserve the authentication failure, stop the operation without replaying the rejected request, and emit no successful result.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Privacy and consent](../../axm.system.spec.md#privacy-and-consent)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `cli/registry-management-preserves-authentication-failures`.

- `AgentXM Registry API 0.1.0`

## Evidence

Platform checks using decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
