---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/diagnostics/export-names-its-destination.requirement.spec.md#diagnostic-export-names-its-source-and-destination-as-positionals"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Diagnostic export names its source and destination as positionals

## Statement

Diagnostic export shall require the diagnostic ID and destination as positionals, followed by no further positional inputs, and require --review-sha256 for the reviewed record. Help shall identify the destination as a new local file that is never uploaded and identify the review hash as required.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Privacy and consent](<../goals.md#privacy-and-consent>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Activity can reveal sensitive workspace context even when a command succeeds.

### Origin

Established as `cli/diagnostics/export-names-its-destination`.

- [`system/reliability/failure-diagnostics-can-be-reviewed-and-exported`](<system-reliability-failure-diagnostics-can-be-reviewed-and-exported.requirement.spec-report.md>)

## Evidence

Memory checks using contract (per-change).

## Verification

- [Memory checks in export-names-its-destination.test.ts](<../../apps/cli/src/root/diagnostics/export-names-its-destination.test.ts>)

---

[View source](<../../specs/requirements/cli/diagnostics/export-names-its-destination.requirement.spec.md#diagnostic-export-names-its-source-and-destination-as-positionals>)
