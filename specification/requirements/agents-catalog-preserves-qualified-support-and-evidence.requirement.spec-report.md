---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/agents/catalog/preserves-qualified-support-and-evidence.requirement.spec.md#agent-catalog-claims-preserve-uncertainty-conditions-and-evidence-boundaries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Agent catalog claims preserve uncertainty, conditions, and evidence boundaries

## Statement

When publishing agent capability claims, AXM shall distinguish unknown native availability from documented absence, qualify conditional and manual installation, preserve the scope of product and edition research, and report source review separately from attributable execution verification.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `agents/catalog/preserves-qualified-support-and-evidence`.

## Evidence

Memory checks using example, contract (per-change).

Controlled catalog claims establish reporting semantics, not current vendor behavior or actual vendor execution. To close this gap, attach separately attributable source and vendor runtime evidence to the claims being published.

## Verification

- [Memory checks in reference.test.ts](<../../packages/core/extension-model/src/unstable/agent-capabilities/reference.test.ts>)

---

[View source](<../../specs/requirements/agents/catalog/preserves-qualified-support-and-evidence.requirement.spec.md#agent-catalog-claims-preserve-uncertainty-conditions-and-evidence-boundaries>)
