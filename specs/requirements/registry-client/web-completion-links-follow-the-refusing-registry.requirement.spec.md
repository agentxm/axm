---
type: requirement-spec
id: registry-client_web-completion-links-follow-the-refusing-registry
verification:
  - name: "Memory checks in web-completion-links-follow-the-refusing-registry.test.ts"
    source: ../../../packages/supporting/registry-client/src/web-completion-links-follow-the-refusing-registry.test.ts
---

# Web completion links follow the Registry that refused

## Statement

When a Registry refuses an operation that only a browser session may perform, AXM shall link the web surface paired with that Registry, and shall link AgentXM support for a suspended identity whichever Registry refused.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `registry-client/web-completion-links-follow-the-refusing-registry`.

- [`cli/authentication/settings-links-follow-the-selected-registry`](../cli/authentication/settings-links-follow-the-selected-registry.requirement.spec.md)

## Evidence

Memory checks using example, decision-table (per-change).

Recorded Registry refusals pass through the public failure translation; the suggested links are its whole observable result.
