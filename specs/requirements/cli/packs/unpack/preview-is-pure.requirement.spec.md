---
type: requirement-spec
id: cli_packs_unpack_preview-is-pure
verification:
  - name: "Platform checks in unpack-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/unpack/unpack-preview-is-pure.test.ts
---

# Pack unpack preview describes the promotions without changing any state

## Statement

When packs unpack runs in preview mode against an installed pack, it shall report the members it would promote to direct entries and the pack it would remove with a previewed outcome and shall not change settings, the lockfile, canonical content, or agent projections; and when the named pack is not configured it shall report that and change nothing.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/packs/unpack/preview-is-pure`.

- [`cli/install/preview-is-pure`](../../install/preview-is-pure.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
