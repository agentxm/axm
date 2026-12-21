---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/packs/unpack/promotes-members-without-overwriting-direct-intent.requirement.spec.md#unpack-keeps-members-installed-as-direct-declarations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unpack keeps members installed as direct declarations

## Statement

When a person unpacks a configured pack with complete member resolutions, AXM shall preserve its installed leaf members as direct workspace declarations, retain existing direct declarations unchanged, carry a configuration-only member entry's preferences into the declaration it creates rather than treating that entry as an existing declaration, and remove the pack declaration.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/unpack/promotes-members-without-overwriting-direct-intent`.

## Evidence

Platform checks using example, decision-table (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in unpack-promotes-members-without-overwriting-direct-intent.test.ts](<../../packages/core/workspace-features/src/lifecycle/unpack/unpack-promotes-members-without-overwriting-direct-intent.test.ts>)

---

[View source](<../../specs/requirements/cli/packs/unpack/promotes-members-without-overwriting-direct-intent.requirement.spec.md#unpack-keeps-members-installed-as-direct-declarations>)
