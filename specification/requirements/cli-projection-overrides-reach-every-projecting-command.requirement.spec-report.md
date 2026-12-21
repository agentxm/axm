---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/projection-overrides-reach-every-projecting-command.requirement.spec.md#whole-file-projection-overrides-reach-every-command-that-writes-or-deletes-projections"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Whole-file projection overrides reach every command that writes or deletes projections

## Statement

Every command that can write a whole-file projection shall accept --replace-unrecorded and every command that can delete one shall accept --discard-modified; each flag shall carry one definition and reach the projection writers only from the command's own parsed value; a refusal of an unrecorded file shall name the same invocation with --replace-unrecorded; and without --discard-modified a recorded file modified since AXM last wrote it shall be retained and reported, while with it the file shall be deleted.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

Commands that reach projection writers only through a confirmation they do not own (authoring, forking, demotion, pack membership edits, migration) keep both policies and offer neither flag; their refusals name no flag.

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/projection-overrides-reach-every-projecting-command`.

- [`cli/force-bypasses-only-named-policies`](<cli-force-bypasses-only-named-policies.requirement.spec-report.md>)

- [`workspace/subagents/native-locations-respect-shape-and-proof`](<workspace-subagents-native-locations-respect-shape-and-proof.requirement.spec-report.md>)

## Evidence

Platform checks using contract, decision-table, static, example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

The overrides are exercised through `axm sync`; the other registered routes reach the same posture through `withManagedOutputOverrides`, which the static checks below cover for every call site. To close this gap, the specification harness exports a driver for every projecting command path, letting the decision table run per path.

## Verification

- [Platform checks in projection-overrides-reach-every-projecting-command.test.ts](<../../apps/cli/src/cli-flags/projection-overrides-reach-every-projecting-command.test.ts>)

---

[View source](<../../specs/requirements/cli/projection-overrides-reach-every-projecting-command.requirement.spec.md#whole-file-projection-overrides-reach-every-command-that-writes-or-deletes-projections>)
