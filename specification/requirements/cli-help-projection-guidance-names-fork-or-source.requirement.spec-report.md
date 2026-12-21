---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/projection-guidance-names-fork-or-source.requirement.spec.md#projection-help-points-to-an-editable-source-or-to-the-fork-command"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Projection help points to an editable source or to the fork command

## Statement

AXM help for generated projections shall direct edits to the source of a workspace-authored extension and, for an acquired extension, shall mark its content immutable and point to axm fork, because projected files carry no guidance of their own.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Knowledge access](<../goals.md#knowledge-access>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/projection-guidance-names-fork-or-source`.

## Evidence

Memory checks using example (per-change).

The guidance a person reads is the bundled help topic text; reading that text directly shows exactly what the operator sees, without rendering a projection.

## Verification

- [Memory checks in projection-guidance-names-fork-or-source.test.ts](<../../apps/cli/src/root/help/projection-guidance-names-fork-or-source.test.ts>)

---

[View source](<../../specs/requirements/cli/help/projection-guidance-names-fork-or-source.requirement.spec.md#projection-help-points-to-an-editable-source-or-to-the-fork-command>)
