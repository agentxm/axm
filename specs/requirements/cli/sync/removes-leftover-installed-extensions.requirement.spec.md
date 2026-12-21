---
type: requirement-spec
id: cli_sync_removes-leftover-installed-extensions
verification:
  - name: "Acceptance platform checks in removes-leftover-installed-extensions.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/removes-leftover-installed-extensions.test.ts
  - name: "Additional process checks in leftover-installed-extensions.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts
---

# Sync removes installed extensions that desired state no longer includes

## Statement

When an extension proven by accepted metadata in the install root is reached by no desired route, sync shall preview its canonical path for removal as unreachable acquired content, and shall remove that extension's package directory, any accepted record for it, and the agent projections AXM owns for it without following symbolic links out of the install root, leaving desired extensions and unproven install-root content untouched even after total accepted metadata loss, and shall report convergence only when no such extension remains.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/removes-leftover-installed-extensions`.

- Supersedes `cli/sync/removes-leftover-installed-packages`.

- [`cli/sync/realizes-desired-state`](realizes-desired-state.requirement.spec.md)

- [`cli/sync/preserves-unowned-agent-content`](preserves-unowned-agent-content.requirement.spec.md)

## Evidence

Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
