---
type: requirement-spec
id: cli_packs_unpack_promotes-members-without-overwriting-direct-intent
verification:
  - name: "Platform checks in unpack-promotes-members-without-overwriting-direct-intent.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/unpack/unpack-promotes-members-without-overwriting-direct-intent.test.ts
---

# Unpack keeps members installed as direct declarations

## Statement

When a person unpacks a configured pack with complete member resolutions, AXM shall preserve its installed leaf members as direct workspace declarations, retain existing direct declarations unchanged, carry a configuration-only member entry's preferences into the declaration it creates rather than treating that entry as an existing declaration, and remove the pack declaration.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/unpack/promotes-members-without-overwriting-direct-intent`.

## Evidence

Platform checks using example, decision-table (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
