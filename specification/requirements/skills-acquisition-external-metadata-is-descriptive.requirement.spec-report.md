---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/skills/acquisition/external-metadata-is-descriptive.requirement.spec.md#external-skill-metadata-describes-content-without-gating-acquisition"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# External skill metadata describes content without gating acquisition

## Statement

When reading externally distributed SKILL.md content, AXM shall extract available display metadata without rejecting additional fields, nonstandard names or metadata values, and shall leave unavailable metadata absent without altering the source content or applying authoring conformance checks.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `skills/acquisition/external-metadata-is-descriptive`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in external-metadata-is-descriptive.test.ts](<../../packages/core/extension-content/src/content/external-metadata-is-descriptive.test.ts>)

---

[View source](<../../specs/requirements/skills/acquisition/external-metadata-is-descriptive.requirement.spec.md#external-skill-metadata-describes-content-without-gating-acquisition>)
