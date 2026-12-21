---
type: requirement-spec
id: workspace_mcps_shared-native-writes-require-compatible-authority
verification:
  - name: "Platform checks in shared-native-writes-require-compatible-authority.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/agent-adapters/mcps/shared-native-writes-require-compatible-authority.test.ts
---

# Shared MCP declarations authorize entries under compatible readers

## Statement

AXM shall write each physical MCP file once only when its complete format, declared servers-container path, and rendered entry satisfy the configured applicable native readers, with other catalog readers reported only as potential readers, and a validated declaration authorizes creation or complete replacement of its named entry independently of native ownership metadata; compatible aliases of the same interpreted container shall remain one declaration on repetition, while alias escapes and stale import candidates shall leave native files unchanged. For Antigravity, AXM shall preserve explicit working directories, write Streamable HTTP using the canonical endpoint field and refuse legacy SSE or replacement that could lose native options.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/mcps/shared-native-writes-require-compatible-authority`.

- [`cli/mcps/projects-to-every-configured-agent`](../../cli/mcps/projects-to-every-configured-agent.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Temporary native files and symbolic links expose physical sharing, unowned entries, and stale adoption.
