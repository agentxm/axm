---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extensions/hooks/resolve-typed-consumer-configuration.requirement.spec.md#hook-configuration-preserves-typed-values-and-symbolic-secrets"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Hook configuration preserves typed values and symbolic secrets

## Statement

AXM shall validate Hook consumer configuration against author declarations, apply explicit consumer values before defaults without modifying package source, reject unknown keys and missing required or invalid values, and preserve secret values exclusively as symbolic environment references without resolving them.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extensions/hooks/resolve-typed-consumer-configuration`.

## Evidence

Memory checks using example, decision-table (per-change).

The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.

## Verification

- [Acceptance memory checks in configuration.test.ts](<../../packages/core/extension-model/src/unstable/hooks/configuration.test.ts>)
- [Additional process checks in workspace-hook-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/extensions/hooks/resolve-typed-consumer-configuration.requirement.spec.md#hook-configuration-preserves-typed-values-and-symbolic-secrets>)
