---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/subagents/selection-keeps-native-implementations-independent.requirement.spec.md#subagent-selection-composes-only-explicit-customization-and-keeps-native-definitions-complete"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Subagent selection composes only explicit customization and keeps native definitions complete

## Statement

AXM shall select a target's complete native implementation without merging the portable core, otherwise apply only its explicit instruction append or replacement and native configuration to the core, report unsupported when neither exists, and identify only the selected implementation's compile-time dependencies.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `subagents/selection-keeps-native-implementations-independent`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in subagent-selection.test.ts](<../../packages/core/extension-content/src/content/subagent-selection.test.ts>)

---

[View source](<../../specs/requirements/subagents/selection-keeps-native-implementations-independent.requirement.spec.md#subagent-selection-composes-only-explicit-customization-and-keeps-native-definitions-complete>)
