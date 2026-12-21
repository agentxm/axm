---
type: requirement-spec
id: cli_discover_reports-companions-for-detected-dependencies
verification:
  - name: "Platform checks in reports-companions-for-detected-dependencies.test.ts"
    source: ../../../../packages/core/workspace-features/src/discovery/discover/reports-companions-for-detected-dependencies.test.ts
---

# Discover reports companions for actual project dependencies

## Statement

When discovering companion extensions, AXM shall report Registry recommendations only for dependencies detected in the selected project, using observed installed identity, version, and metadata location for npm dependencies including ranges, aliases, linked workspace packages, local packages, and hoisted installations, preserving declaration provenance and the Registry-provided attestation information.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/discover/reports-companions-for-detected-dependencies`.

- `apps/cli/src/root/discover/handler.test.ts`

- `packages/core/workspace-features/src/discovery/discover.test.ts`

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
