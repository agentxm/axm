---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/agents/catalog/native-config-readers-are-independent.requirement.spec.md#native-configuration-readers-remain-distinct-from-axm-writer-support"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native configuration readers remain distinct from AXM writer support

## Statement

AXM shall expose documented native configuration locations independently of writer support, declare scope, root, file shape, conditions, and evidence for each location, represent unknown locations without inventing paths, and require writer selections to reference canonical native declarations and native entry dialects without duplicating those contracts.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `agents/catalog/native-config-readers-are-independent`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in native-config-readers.test.ts](<../../packages/core/extension-model/src/unstable/agent-capabilities/native-config-readers.test.ts>)

---

[View source](<../../specs/requirements/agents/catalog/native-config-readers-are-independent.requirement.spec.md#native-configuration-readers-remain-distinct-from-axm-writer-support>)
