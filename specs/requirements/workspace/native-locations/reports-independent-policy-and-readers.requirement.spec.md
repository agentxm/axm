---
type: requirement-spec
id: workspace_native-locations_reports-independent-policy-and-readers
verification:
  - name: "Acceptance platform checks in native-artifact-locations.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/native-artifact-locations.test.ts
  - name: "Additional process checks in packs.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/packs.e2e.test.ts
---

# Native location observations distinguish policy and reader evidence

## Statement

AXM shall report one physical ownership unit with all declared aliases, distinguish configured consumers from potential native readers and shared Skill policy, refresh region consumers after dependent instruction aliases are reconciled, observe a dangling link at a region reader path as a reader exactly when its link target addresses the region, even while the region file is missing, and otherwise as neither a reader nor an observation failure, retain conditional reader applicability as explicit uncertainty, preserve actual mutation state across duplicate consumers, distinguish completed removal from bounded retirement that retains user contents, and keep native availability unverified without runtime evidence.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/native-locations/reports-independent-policy-and-readers`.

## Evidence

Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.

Platform checks using example (per-change).

Production native-location observation resolves actual files and symbolic links, including dangling aliases and bounded copied-directory retirement.
