---
type: requirement-spec
id: agents_catalog_native-config-readers-are-independent
verification:
  - name: "Memory checks in native-config-readers.test.ts"
    source: ../../../../packages/core/extension-model/src/unstable/agent-capabilities/native-config-readers.test.ts
---

# Native configuration readers remain distinct from AXM writer support

## Statement

AXM shall expose documented native configuration locations independently of writer support, declare scope, root, file shape, conditions, and evidence for each location, represent unknown locations without inventing paths, and require writer selections to reference canonical native declarations and native entry dialects without duplicating those contracts.

## Applies to

**Targets:** [Extension Model](../../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `agents/catalog/native-config-readers-are-independent`.

## Evidence

Memory checks using example (per-change).
