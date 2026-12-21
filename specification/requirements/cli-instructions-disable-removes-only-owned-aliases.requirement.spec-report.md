---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/instructions/disable/removes-only-owned-aliases.requirement.spec.md#disabling-instruction-file-management-removes-only-what-axm-owns"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Disabling instruction-file management removes only what AXM owns

## Statement

When instruction-file management is disabled, AXM shall record the choice in axm.json and remove only the alias files and ignore regions it owns, and shall preserve authored instruction content and unrelated ignore entries. A copy is removed only when its bytes are what AXM last recorded writing or the current source; a copy modified since then is retained and reported unless modified copies are explicitly discarded, and the recorded projection rows are withdrawn either way.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/disable/removes-only-owned-aliases`.

- Supersedes `cli/instructions/management-is-explicit`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Open questions

When a configured alias path contains an unowned human file, current disable refuses the whole operation; decide whether disabling should preserve that file and still record disabled management. The current preservation promise does not independently choose that policy.

## Verification

- [Platform checks in removes-only-owned-aliases.test.ts](<../../packages/core/workspace-features/src/configuration/instructions/removes-only-owned-aliases.test.ts>)

---

[View source](<../../specs/requirements/cli/instructions/disable/removes-only-owned-aliases.requirement.spec.md#disabling-instruction-file-management-removes-only-what-axm-owns>)
