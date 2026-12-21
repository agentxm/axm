---
type: requirement-spec
id: cli_hooks_import-file-is-unambiguous
verification:
  - name: "Memory checks in import-file-is-unambiguous.test.ts"
    source: ../../../../apps/cli/src/root/hooks/import-file-is-unambiguous.test.ts
---

# Hook import distinguishes the definition file from inline configuration

## Statement

Hook import shall accept a source directory and destination extension, expose --file with default hooks.json for the source definition file, and reject --configuration. Inline --configuration shall remain available on hook install, configure, and test.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/import-file-is-unambiguous`.

## Evidence

Memory checks using contract, decision-table (per-change).
