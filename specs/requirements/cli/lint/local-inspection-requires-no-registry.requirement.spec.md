---
type: requirement-spec
id: cli_lint_local-inspection-requires-no-registry
verification:
  - name: "Acceptance platform checks in local-inspection-requires-no-registry.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/local-inspection-requires-no-registry.test.ts
  - name: "Additional process checks in local-inspection-without-registry.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/local-inspection-without-registry.e2e.test.ts
---

# Local lint does not consult the Registry

## Statement

Lint shall inspect local workspace facts without consulting the Registry, including when installed extensions have changed lifecycle metadata.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/local-inspection-requires-no-registry`.

- Supersedes `cli/lint/reports-deprecated-installed`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

The compiled CLI inspects a real installed local Skill while its configured Registry returns 503 to every request. An independent HTTP journal stays empty for local inspection and observes an explicit remote-read control.
