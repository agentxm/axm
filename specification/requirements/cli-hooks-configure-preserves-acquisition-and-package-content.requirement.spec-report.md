---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/configure/preserves-acquisition-and-package-content.requirement.spec.md#hook-extension-configuration-changes-consumer-values-without-acquiring-another-package"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Hook extension configuration changes consumer values without acquiring another package

## Statement

When a person configures an installed hook extension after satisfying applicable execution-review and current-access requirements, AXM shall validate and replace consumer values, reconcile active native registrations, preserve immutable package content and accepted resolution, retain disabled state and source-less Pack membership, and refuse stale or unowned packages without changing workspace state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/configure/preserves-acquisition-and-package-content`.

- [`extensions/hooks/resolve-typed-consumer-configuration`](<extensions-hooks-resolve-typed-consumer-configuration.requirement.spec-report.md>)

- [`workspace/acknowledge-external-execution`](<workspace-acknowledge-external-execution.requirement.spec-report.md>)

- [`workspace/recheck-registry-exposure`](<workspace-recheck-registry-exposure.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Real native files and package archives demonstrate preserved content, registration replacement, and source ownership.

The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.

## Verification

- [Acceptance platform checks in configuration-preserves-acquisition.test.ts](<../../packages/core/workspace-features/src/configuration/hooks/configuration-preserves-acquisition.test.ts>)
- [Additional process checks in workspace-hook-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/configure/preserves-acquisition-and-package-content.requirement.spec.md#hook-extension-configuration-changes-consumer-values-without-acquiring-another-package>)
