---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/import-file-is-unambiguous.requirement.spec.md#hook-import-distinguishes-the-definition-file-from-inline-configuration"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Hook import distinguishes the definition file from inline configuration

## Statement

Hook import shall accept a source directory and destination extension, expose --file with default hooks.json for the source definition file, and reject --configuration. Inline --configuration shall remain available on hook install, configure, and test.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/import-file-is-unambiguous`.

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in import-file-is-unambiguous.test.ts](<../../apps/cli/src/root/hooks/import-file-is-unambiguous.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/import-file-is-unambiguous.requirement.spec.md#hook-import-distinguishes-the-definition-file-from-inline-configuration>)
