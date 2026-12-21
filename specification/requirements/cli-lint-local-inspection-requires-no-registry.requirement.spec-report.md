---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/local-inspection-requires-no-registry.requirement.spec.md#local-lint-does-not-consult-the-registry"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local lint does not consult the Registry

## Statement

Lint shall inspect local workspace facts without consulting the Registry, including when installed extensions have changed lifecycle metadata.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/local-inspection-requires-no-registry`.

- Supersedes `cli/lint/reports-deprecated-installed`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

The compiled CLI inspects a real installed local Skill while its configured Registry returns 503 to every request. An independent HTTP journal stays empty for local inspection and observes an explicit remote-read control.

## Verification

- [Acceptance platform checks in local-inspection-requires-no-registry.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/local-inspection-requires-no-registry.test.ts>)
- [Additional process checks in local-inspection-without-registry.e2e.test.ts](<../../apps/cli-e2e/src/local-inspection-without-registry.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/local-inspection-requires-no-registry.requirement.spec.md#local-lint-does-not-consult-the-registry>)
