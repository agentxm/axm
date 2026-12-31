---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/migrate/review-deprecated-extensions.requirement.spec.md#review-deprecated-extensions-together-during-update-or-migration"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Review deprecated extensions together during update or migration

## Statement

Interactive migration shall go directly to a default-negative confirmation for a single recommended removal. When more choices are available, it shall offer one editable review of replacements, removals and retained installations with applicable keyboard controls visible on narrow terminals, followed by confirmation. Pack-managed members shall identify their owners without offering independent changes.

After a successful interactive extension update, AXM shall offer actionable migrations directly and preserve completed updates if the migration is declined, cancelled or unsuccessful. AXM shall combine deprecation and archive notices for the same extension, keep archived-only status informational and retain publisher detail in verbose output. An explicit Keep or a negative answer to a single post-update removal shall suppress repeat prompts locally for the same user, workspace and unchanged guidance and choices. Cancellation shall not save a decision. Explicit migration remains available.

Unattended updates shall keep deprecated installations. Unattended workspace migration requires explicit --all to apply the recommendations or --preview to inspect them.

Confirmation shall identify the selected changes without counting the selection itself as a warning. For a pack withdrawal, review and successful completion shall name the removed and retained members and identify their remaining sources, grouping a common retention reason once.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/migrate/review-deprecated-extensions`.

## Evidence

Process checks using example (per-change).

The built CLI reads a local Registry and writes a real workspace. Interactive examples exercise terminal input on macOS and Linux.

## Verification

- [Process checks in migration-review.e2e.test.ts](<../../apps/cli-e2e/src/migration-review.e2e.test.ts>)
- [Memory checks in pack-operations-name-affected-members.test.ts](<../../apps/cli/src/pack-operations-name-affected-members.test.ts>)

---

[View source](<../../specs/requirements/cli/migrate/review-deprecated-extensions.requirement.spec.md#review-deprecated-extensions-together-during-update-or-migration>)
