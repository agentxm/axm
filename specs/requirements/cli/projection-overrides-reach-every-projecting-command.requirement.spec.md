---
type: requirement-spec
id: cli_projection-overrides-reach-every-projecting-command
verification:
  - name: "Platform checks in projection-overrides-reach-every-projecting-command.test.ts"
    source: ../../../apps/cli/src/cli-flags/projection-overrides-reach-every-projecting-command.test.ts
---

# Whole-file projection overrides reach every command that writes or deletes projections

## Statement

Every command that can write a whole-file projection shall accept --replace-unrecorded and every command that can delete one shall accept --discard-modified; each flag shall carry one definition and reach the projection writers only from the command's own parsed value; a refusal of an unrecorded file shall name the same invocation with --replace-unrecorded; and without --discard-modified a recorded file modified since AXM last wrote it shall be retained and reported, while with it the file shall be deleted.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

Commands that reach projection writers only through a confirmation they do not own (authoring, forking, demotion, pack membership edits, migration) keep both policies and offer neither flag; their refusals name no flag.

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/projection-overrides-reach-every-projecting-command`.

- [`cli/force-bypasses-only-named-policies`](force-bypasses-only-named-policies.requirement.spec.md)

- [`workspace/subagents/native-locations-respect-shape-and-proof`](../workspace/subagents/native-locations-respect-shape-and-proof.requirement.spec.md)

## Evidence

Platform checks using contract, decision-table, static, example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

The overrides are exercised through `axm sync`; the other registered routes reach the same posture through `withManagedOutputOverrides`, which the static checks below cover for every call site. To close this gap, the specification harness exports a driver for every projecting command path, letting the decision table run per path.
