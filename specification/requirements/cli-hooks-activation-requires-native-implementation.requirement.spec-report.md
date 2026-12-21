---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/activation/requires-native-implementation.requirement.spec.md#hook-activation-requires-native-semantics-without-instruction-fallback"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Hook activation requires native semantics without instruction fallback

## Statement

When enabling a Hook, AXM shall require a supported native implementation for every configured target and shall block unavailable implementations without rewriting instructions or creating advisory fallback regions. A supported activation shall use native settings and leave instruction content unchanged.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/activation/requires-native-implementation`.

## Evidence

Platform checks using example, decision-table (per-change).

Activation over real workspace files observes the only allowed Hook activation mechanism.

## Verification

- [Platform checks in hooks-require-native-implementation.test.ts](<../../packages/core/workspace-features/src/lifecycle/activation/hooks-require-native-implementation.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/activation/requires-native-implementation.requirement.spec.md#hook-activation-requires-native-semantics-without-instruction-fallback>)
