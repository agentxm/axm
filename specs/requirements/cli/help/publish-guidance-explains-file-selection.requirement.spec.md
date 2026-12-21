---
type: requirement-spec
id: cli_help_publish-guidance-explains-file-selection
verification:
  - name: "Memory checks in publish-guidance-explains-file-selection.test.ts"
    source: ../../../../apps/cli/src/root/help/publish-guidance-explains-file-selection.test.ts
---

# Authors can decide which files a release needs

## Statement

AXM authoring help shall lead authors to publication guidance that explains how a consumer workflow and the purpose of a file inform its inclusion in the candidate archive.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/publish-guidance-explains-file-selection`.

## Evidence

Memory checks using example (per-change).

The bundled authoring and publish topics expose the documented decision and the preview command; a reader's file choices require separate observation.
