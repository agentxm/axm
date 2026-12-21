---
type: requirement-spec
id: cli_version_machine-result-identifies-manifest-change
verification:
  - name: "Platform checks in machine-result-identifies-manifest-change.test.ts"
    source: ../../../../apps/cli/src/root/version/machine-result-identifies-manifest-change.test.ts
---

# Machine version output identifies the manifest and before and after versions

## Statement

When a version change runs in machine mode, AXM shall emit one plan-result document identifying the selected extension, manifest path, previous and resulting versions, and whether a change was applied or unnecessary.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A version is a promise about a specific release. Authors need to know which manifest they are revising.

### Origin

Established as `cli/version/machine-result-identifies-manifest-change`.

- [`apps/cli/src/root/version/command.ts`](../../../../apps/cli/src/root/version/command.ts)

- [`packages/core/workspace-features/src/authoring/version/change-authored-version.ts`](../../../../packages/core/workspace-features/src/authoring/version/change-authored-version.ts)

## Evidence

Platform checks using example, decision-table (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

## Open questions

Whether the version machine result stays a plan-result document once the authoring use case returns a version-specific typed outcome is undecided; if it is replaced, the units and counts assertions here must be re-accepted.
