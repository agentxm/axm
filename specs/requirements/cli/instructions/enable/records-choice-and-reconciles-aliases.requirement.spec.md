---
type: requirement-spec
id: cli_instructions_enable_records-choice-and-reconciles-aliases
verification:
  - name: "Acceptance platform checks in records-choice-and-reconciles-aliases.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/instructions/records-choice-and-reconciles-aliases.test.ts
  - name: "Additional process checks in instructions-file-options.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/instructions-file-options.e2e.test.ts
---

# Enabling instruction-file management records the explicit choice and reconciles aliases together

## Statement

When instruction-file management is enabled, AXM shall record the explicit choice and its source file in axm.json and shall reconcile the alias files and ignore regions it owns in the same operation. Without source, alias, recorded projection, or real contribution evidence, enabled management shall remain settled without creating empty sources, aliases, or alias-only ignore entries. The first real source content or eligible Rule/Knowledge contribution shall reconcile required aliases in the same operation. An alias copy is byte-identical to its source. A differing file at an alias path that AXM has no record of writing blocks the operation unless replacing unrecorded files is explicitly requested.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/enable/records-choice-and-reconciles-aliases`.

- [`cli/mutations-are-closure-atomic`](../../mutations-are-closure-atomic.requirement.spec.md)

- [`cli/invalid-ownership-markers-block-reconciliation`](../../invalid-ownership-markers-block-reconciliation.requirement.spec.md)
- Supersedes `cli/instructions/management-is-explicit`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

The installed parser selects an authored file and gitignore policy, and the disk witness compares the requested source, aliases, settings and ignore region before and after preview and apply.
