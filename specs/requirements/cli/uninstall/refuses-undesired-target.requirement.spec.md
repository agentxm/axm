---
type: requirement-spec
id: cli_uninstall_refuses-undesired-target
verification:
  - name: "Acceptance platform checks in refuses-undesired-target.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/uninstall/refuses-undesired-target.test.ts
  - name: "Additional process checks in leftover-installed-extensions.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts
---

# Uninstall refuses an installed extension the workspace does not configure

## Statement

A root or typed uninstall shall preserve qualified identity through selection and shall never uninstall a different owner’s extension by local name. When a root or type uninstall names an identity that no desired route reaches while it is installed in the install root, it shall refuse as an unmet precondition before any change and tell the user that axm sync reconciles installed extensions that are not configured; and every uninstall preview and result shall list as removed only paths that exist and are removed, and as updated only files whose content changes.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/refuses-undesired-target`.

- [`cli/uninstall/is-idempotent`](is-idempotent.requirement.spec.md)

- [`cli/uninstall/reports-removed-and-retained-state`](reports-removed-and-retained-state.requirement.spec.md)

## Evidence

Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.

Platform checks using decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
