---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/mcp-inputs-belong-to-typed-route.requirement.spec.md#mcp-distribution-and-binding-inputs-belong-to-mcp-installation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP distribution and binding inputs belong to MCP installation

## Statement

Root install shall reject the MCP-specific --bind, --bind-env, --distribution, --native-oauth, and --as options, while mcps install shall accept them. Root install shall accept the --mcp-server source selector; this selector identifies extensions to install without configuring their native bindings.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/mcp-inputs-belong-to-typed-route`.

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in mcp-inputs-belong-to-typed-route.test.ts](<../../apps/cli/src/root/install/mcp-inputs-belong-to-typed-route.test.ts>)

---

[View source](<../../specs/requirements/cli/install/mcp-inputs-belong-to-typed-route.requirement.spec.md#mcp-distribution-and-binding-inputs-belong-to-mcp-installation>)
