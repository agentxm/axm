---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/mcps/removes-shared-native-containers-once.requirement.spec.md#mcp-withdrawal-groups-physical-consumers-before-any-native-mutation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP withdrawal groups physical consumers before any native mutation

## Statement

AXM shall preflight all co-reader native container contracts before withdrawing MCP entries, mutate each shared physical file once, and preserve alias routes, unselected values, and native containers without ownership receipts.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/mcps/removes-shared-native-containers-once`.

## Evidence

Platform checks using example (per-change).

Real native config files and links reveal duplicate publication and incomplete preflight.

## Verification

- [Platform checks in removes-shared-native-containers-once.test.ts](<../../packages/core/workspace-kernel/src/projection/mcps/removes-shared-native-containers-once.test.ts>)

---

[View source](<../../specs/requirements/workspace/mcps/removes-shared-native-containers-once.requirement.spec.md#mcp-withdrawal-groups-physical-consumers-before-any-native-mutation>)
