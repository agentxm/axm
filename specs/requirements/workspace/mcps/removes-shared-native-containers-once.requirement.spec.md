---
type: requirement-spec
id: workspace_mcps_removes-shared-native-containers-once
verification:
  - name: "Platform checks in removes-shared-native-containers-once.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/mcps/removes-shared-native-containers-once.test.ts
---

# MCP withdrawal groups physical consumers before any native mutation

## Statement

AXM shall preflight all co-reader native container contracts before withdrawing MCP entries, mutate each shared physical file once, and preserve alias routes, unselected values, and native containers without ownership receipts.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/mcps/removes-shared-native-containers-once`.

## Evidence

Platform checks using example (per-change).

Real native config files and links reveal duplicate publication and incomplete preflight.
