---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/import/preview-is-pure.requirement.spec.md#mcp-import-conversion-preview-describes-the-change-without-changing-workspace-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP import conversion preview describes the change without changing workspace state

## Statement

When mcps import previews conversion of a native server into an authored extension, whether or not it would enable the extension, it shall describe the extension, settings declaration, and native file changes without writing any workspace state or requesting confirmation.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/mcps/import/preview-is-pure`.

- [`cli/mcps/import/creates-authored-extension-from-native-server`](<cli-mcps-import-creates-authored-extension-from-native-server.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Production authoring reads and changes a native temporary workspace; file snapshots observe source preservation, declarations and realized outputs.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/authoring/import/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/import/preview-is-pure.requirement.spec.md#mcp-import-conversion-preview-describes-the-change-without-changing-workspace-state>)
