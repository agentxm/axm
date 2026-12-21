---
type: requirement-spec
id: cli_pack-operations-name-affected-members
verification:
  - name: "Memory checks in pack-operations-name-affected-members.test.ts"
    source: ../../../apps/cli/src/pack-operations-name-affected-members.test.ts
---

# Pack changes distinguish membership edits, extension removals and retained extensions

## Statement

Preview and successful completion shall count each extension a pack closure changes once by the change it makes, whether the command selected it or a pack reached it, count a shared member only once, count the members a membership edit or withdrawal affects separately from the pack, name the affected packs and members, and explain which remaining packs require an extension that an uninstall keeps.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/pack-operations-name-affected-members`.

- [`cli/uninstall/removes-direct-route-and-recomputes-reachability`](uninstall/removes-direct-route-and-recomputes-reachability.requirement.spec.md)

## Evidence

Memory checks using example, decision-table (per-change).

The count and the identities visible in human output depend on the planned and settled artifacts. Reachability and actual withdrawals belong to the uninstall feature.
