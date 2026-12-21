---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/removes-obsolete-storage-root-links.requirement.spec.md#sync-removes-obsolete-skill-links-only-with-exact-accepted-source-proof"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync removes obsolete skill links only with exact accepted source proof

## Statement

When an agent skill-folder symbolic link points directly to the exact canonical source identified by its accepted resolution and no desired route expects it, including when its target is missing, sync shall remove the link, and sync shall preserve symbolic links without that proof even when they point inside a current AXM storage root.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/removes-obsolete-storage-root-links`.

- [`cli/sync/preserves-unowned-agent-content`](<cli-sync-preserves-unowned-agent-content.requirement.spec-report.md>)

## Evidence

Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Acceptance platform checks in removes-obsolete-storage-root-links.test.ts](<../../packages/core/workspace-features/src/sync/removes-obsolete-storage-root-links.test.ts>)
- [Additional process checks in leftover-installed-extensions.e2e.test.ts](<../../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/removes-obsolete-storage-root-links.requirement.spec.md#sync-removes-obsolete-skill-links-only-with-exact-accepted-source-proof>)
