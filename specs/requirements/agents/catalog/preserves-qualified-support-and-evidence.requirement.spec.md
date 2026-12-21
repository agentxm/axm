---
type: requirement-spec
id: agents_catalog_preserves-qualified-support-and-evidence
verification:
  - name: "Memory checks in reference.test.ts"
    source: ../../../../packages/core/extension-model/src/unstable/agent-capabilities/reference.test.ts
---

# Agent catalog claims preserve uncertainty, conditions, and evidence boundaries

## Statement

When publishing agent capability claims, AXM shall distinguish unknown native availability from documented absence, qualify conditional and manual installation, preserve the scope of product and edition research, and report source review separately from attributable execution verification.

## Applies to

**Targets:** [Extension Model](../../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `agents/catalog/preserves-qualified-support-and-evidence`.

## Evidence

Memory checks using example, contract (per-change).

Controlled catalog claims establish reporting semantics, not current vendor behavior or actual vendor execution. To close this gap, attach separately attributable source and vendor runtime evidence to the claims being published.
