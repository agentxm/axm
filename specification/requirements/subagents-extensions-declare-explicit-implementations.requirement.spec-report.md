---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/subagents/extensions-declare-explicit-implementations.requirement.spec.md#subagent-extensions-declare-a-portable-core-or-complete-native-implementations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Subagent extensions declare a portable core or complete native implementations

## Statement

A subagent extension shall declare a described portable core or at least one complete native implementation, permit customization only with a core, identify implementations by canonical agent identity, and reject obsolete fallback and override contracts, reserved customization fields, and unsafe compile-time source paths.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `subagents/extensions-declare-explicit-implementations`.

- Supersedes `subagents/packages-declare-explicit-implementations`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in explicit-implementations.test.ts](<../../packages/core/extension-model/src/unstable/subagents/explicit-implementations.test.ts>)

---

[View source](<../../specs/requirements/subagents/extensions-declare-explicit-implementations.requirement.spec.md#subagent-extensions-declare-a-portable-core-or-complete-native-implementations>)
