---
type: requirement-spec
id: skills_acquisition_external-metadata-is-descriptive
verification:
  - name: "Memory checks in external-metadata-is-descriptive.test.ts"
    source: ../../../../packages/core/extension-content/src/content/external-metadata-is-descriptive.test.ts
---

# External skill metadata describes content without gating acquisition

## Statement

When reading externally distributed SKILL.md content, AXM shall extract available display metadata without rejecting additional fields, nonstandard names or metadata values, and shall leave unavailable metadata absent without altering the source content or applying authoring conformance checks.

## Applies to

**Targets:** [Extension Content](../../../../packages/core/extension-content/specs/extension-content.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `skills/acquisition/external-metadata-is-descriptive`.

## Evidence

Memory checks using example (per-change).
