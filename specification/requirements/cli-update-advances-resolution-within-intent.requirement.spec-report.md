---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/advances-resolution-within-intent.requirement.spec.md#update-advances-the-accepted-resolution-within-durable-intent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update advances the accepted resolution within durable intent

## Statement

Update of a desired Registry extension shall advance its accepted resolution and realized content to the newest version within its effective constraint — the intersection of its durable direct constraint with the range of every Pack that requires it — without changing axm.json or any other extension, shall be a no-op when already current, and when that intersection admits no version shall change nothing and report a conflict naming every contributor. Every type-group spelling of update shall be the root sweep narrowed to one type, so a range never selects a yanked release, a release under the minimum age is taken only under a declared exception or the one-shot override and is otherwise reported as held, an exception on an already accepted release remains an evaluation even when another member of its Pack advances, an unchanged resolution leaves missing or edited content untouched, and an entry pinned to a Git tag or commit is held unchanged while a newer tag is reported, while an entry that follows a Git branch is a no-op that acquires nothing while it is current and its branch has not moved, and advances to the commit the branch moved to once it moves. A bare declaration, one qualified by the configured Registry it binds to, and one qualified by another alias of the same endpoint shall advance identically and keep the author's spelling, while a binding that moves to another Registry endpoint between planning and apply shall commit nothing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/advances-resolution-within-intent`.

- [`workspace/desired-state/effective-constraint-has-one-owner`](<workspace-desired-state-effective-constraint-has-one-owner.requirement.spec-report.md>)

## Evidence

Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.

Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Acceptance platform checks in advances-resolution-within-intent.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/advances-resolution-within-intent.test.ts>)
- [Additional process checks in skills.e2e.test.ts](<../../apps/cli-e2e/src/skills.e2e.test.ts>)
- [Additional process checks in http-registry.e2e.test.ts](<../../apps/cli-e2e/src/http-registry.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/update/advances-resolution-within-intent.requirement.spec.md#update-advances-the-accepted-resolution-within-durable-intent>)
