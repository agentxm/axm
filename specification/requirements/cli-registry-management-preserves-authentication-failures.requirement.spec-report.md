---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/registry-management-preserves-authentication-failures.requirement.spec.md#registry-management-preserves-authentication-failures-without-reporting-success"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Registry management preserves authentication failures without reporting success

## Statement

When a Registry lifecycle or visibility command receives an authentication rejection, AXM shall preserve the authentication failure, stop the operation without replaying the rejected request, and emit no successful result.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `cli/registry-management-preserves-authentication-failures`.

- `AgentXM Registry API 0.1.0`

## Evidence

Platform checks using decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in registry-management-preserves-authentication-failures.test.ts](<../../packages/core/workspace-features/src/publishing/lifecycle/registry-management-preserves-authentication-failures.test.ts>)

---

[View source](<../../specs/requirements/cli/registry-management-preserves-authentication-failures.requirement.spec.md#registry-management-preserves-authentication-failures-without-reporting-success>)
