---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry-client/web-completion-links-follow-the-refusing-registry.requirement.spec.md#web-completion-links-follow-the-registry-that-refused"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Web completion links follow the Registry that refused

## Statement

When a Registry refuses an operation that only a browser session may perform, AXM shall link the web surface paired with that Registry, and shall link AgentXM support for a suspended identity whichever Registry refused.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `registry-client/web-completion-links-follow-the-refusing-registry`.

- [`cli/authentication/settings-links-follow-the-selected-registry`](<cli-authentication-settings-links-follow-the-selected-registry.requirement.spec-report.md>)

## Evidence

Memory checks using example, decision-table (per-change).

Recorded Registry refusals pass through the public failure translation; the suggested links are its whole observable result.

## Verification

- [Memory checks in web-completion-links-follow-the-refusing-registry.test.ts](<../../packages/supporting/registry-client/src/web-completion-links-follow-the-refusing-registry.test.ts>)

---

[View source](<../../specs/requirements/registry-client/web-completion-links-follow-the-refusing-registry.requirement.spec.md#web-completion-links-follow-the-registry-that-refused>)
