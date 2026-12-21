---
type: requirement-spec
id: cli_instructions_disable_removes-only-owned-aliases
verification:
  - name: "Platform checks in removes-only-owned-aliases.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/instructions/removes-only-owned-aliases.test.ts
---

# Disabling instruction-file management removes only what AXM owns

## Statement

When instruction-file management is disabled, AXM shall record the choice in axm.json and remove only the alias files and ignore regions it owns, and shall preserve authored instruction content and unrelated ignore entries. A copy is removed only when its bytes are what AXM last recorded writing or the current source; a copy modified since then is retained and reported unless modified copies are explicitly discarded, and the recorded projection rows are withdrawn either way.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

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
