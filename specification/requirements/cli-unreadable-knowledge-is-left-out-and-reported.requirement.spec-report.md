---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/unreadable-knowledge-is-left-out-and-reported.requirement.spec.md#a-knowledge-bundle-axm-cannot-read-is-left-out-of-the-instructions-file-and-reported"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A Knowledge bundle AXM cannot read is left out of the instructions file and reported

## Statement

When an otherwise authorized operation projects instructions and a desired Knowledge bundle's package cannot be read or differs from its accepted resolution, AXM shall exclude that bundle, report the omission with its reason and remedy on commands that write or inspect the file, and preserve independent operations. Sync and activation that encounter present acquired-content drift shall instead refuse the unsafe closure, preserve its existing files, and report the explicit restoration route.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/unreadable-knowledge-is-left-out-and-reported`.

- [`packages/core/extension-kinds/src/knowledge/manager.ts`](<../../packages/core/extension-kinds/src/knowledge/manager.ts>)

- [`packages/core/workspace-kernel/src/projection/planning.ts`](<../../packages/core/workspace-kernel/src/projection/planning.ts>)

- `packages/core/workspace-features/src/sync/knowledge-exclusions-are-reported.test.ts`

- [`packages/core/workspace-features/src/linting/catalog/workspace/conformance/workspace-state/test-helpers.ts`](<../../packages/core/workspace-features/src/linting/catalog/workspace/conformance/workspace-state/test-helpers.ts>)

## Evidence

Platform checks using example (per-change).

The omission is decided while the instructions file is projected and is reported on the unit that projected it; running a real removal over a real workspace shows both the file that was written and the report that accompanied it.

## Verification

- [Platform checks in unreadable-knowledge-is-left-out-and-reported.test.ts](<../../packages/core/workspace-features/src/lifecycle/uninstall/knowledge/unreadable-knowledge-is-left-out-and-reported.test.ts>)

---

[View source](<../../specs/requirements/cli/unreadable-knowledge-is-left-out-and-reported.requirement.spec.md#a-knowledge-bundle-axm-cannot-read-is-left-out-of-the-instructions-file-and-reported>)
