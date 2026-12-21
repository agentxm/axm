---
type: requirement-spec
id: cli_install_mcp-inputs-belong-to-typed-route
verification:
  - name: "Memory checks in mcp-inputs-belong-to-typed-route.test.ts"
    source: ../../../../apps/cli/src/root/install/mcp-inputs-belong-to-typed-route.test.ts
---

# MCP distribution and binding inputs belong to MCP installation

## Statement

Root install shall reject the MCP-specific --bind, --bind-env, --distribution, --native-oauth, and --as options, while mcps install shall accept them. Root install shall accept the --mcp-server source selector; this selector identifies extensions to install without configuring their native bindings.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/mcp-inputs-belong-to-typed-route`.

## Evidence

Memory checks using contract, decision-table (per-change).
