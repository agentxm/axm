---
type: requirement-spec
id: cli_commands-have-no-alias-routes
verification:
  - name: "Memory checks in commands-have-no-alias-routes.test.ts"
    source: ../../../apps/cli/src/commands-have-no-alias-routes.test.ts
---

# No command is reachable through an alias route

## Statement

Before public launch, no supported command shall be reachable through an alias route; each command shall answer to exactly one invocation path.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../axm.system.spec.md#knowledge-access)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `cli/commands-have-no-alias-routes`.

- Supersedes `cli/command-help-is-complete-and-alias-free`.

## Evidence

Memory checks using model (per-change).

The evidence establishes the pre-launch command surface only; it cannot establish whether alias routes remain prohibited after public launch. To close this gap, public launch, when the alias-route policy is decided and this specification is revised or retired.

## Open questions

The alias prohibition is phrased as a pre-launch condition in its scenario; whether alias routes stay prohibited after public launch is unresolved.
