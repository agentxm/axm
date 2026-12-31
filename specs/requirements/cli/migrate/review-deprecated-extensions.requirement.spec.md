---
type: requirement-spec
id: cli_migrate_review-deprecated-extensions
verification:
  - name: "Process checks in migration-review.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/migration-review.e2e.test.ts
  - name: "Memory checks in pack-operations-name-affected-members.test.ts"
    source: ../../../../apps/cli/src/pack-operations-name-affected-members.test.ts
---

# Review deprecated extensions together during update or migration

## Statement

Interactive migration shall offer one editable review of replacements, removals and retained installations with visible review and cancellation keys on narrow terminals followed by confirmation, also offered after a successful interactive extension update with deprecation warnings, while unattended updates keep deprecated installations and workspace migration requires explicit --all to apply the recommendations or --preview to inspect them.

Confirmation shall identify the selected changes without counting the selection itself as a warning. For a pack withdrawal, review and successful completion shall name the removed and retained members and identify their remaining sources, grouping a common retention reason once.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/migrate/review-deprecated-extensions`.

## Evidence

Process checks using example (per-change).

The built CLI reads a local Registry and writes a real workspace. Interactive examples exercise terminal input on macOS and Linux.
