---
type: requirement-spec
id: cli_mcps_import_extension-enablement-is-explicit
verification:
  - name: "Platform checks in extension-enablement-is-explicit.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/import/extension-enablement-is-explicit.test.ts
---

# Imported extensions are enabled only by an explicit request

## Statement

The --enable option of mcps import shall enable the converted extension when supplied and leaving it disabled when omitted.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/import/extension-enablement-is-explicit`.

- Supersedes `cli/mcps/import/package-enablement-is-explicit`.

- [`apps/cli/src/root/mcps/import.ts`](../../../../../apps/cli/src/root/mcps/import.ts)

- `apps/cli-e2e/src/mcp-adoption-and-import-are-distinct.e2e.test.ts`

- [`apps/cli-e2e/src/fork-import.e2e.test.ts`](../../../../../apps/cli-e2e/src/fork-import.e2e.test.ts)

- [`cli/mcps/projects-to-every-configured-agent`](../projects-to-every-configured-agent.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Activation is carried on the conversion request and settled by the import use case: a real project directory shows the persisted declaration and the native configurations the conversion reconciled, without a built binary.
