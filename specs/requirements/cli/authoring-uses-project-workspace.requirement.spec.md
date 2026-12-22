---
type: requirement-spec
id: cli_authoring-uses-project-workspace
verification:
  - name: "Acceptance memory checks in authoring-uses-project-workspace.test.ts"
    source: ../../../apps/cli/src/root/authoring-uses-project-workspace.test.ts
  - name: "Additional process checks in authoring-uses-project-workspace.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/authoring-uses-project-workspace.e2e.test.ts
---

# Authoring commands use the project workspace

## Statement

Commands that create or change authored extensions shall operate in the selected project workspace and reject a user-scope selector without changing either workspace.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/authoring-uses-project-workspace`.

- `apps/cli/src/root/scope-contract.ts`

- `apps/cli/src/app.test.ts`

- [`apps/cli-e2e/src/authoring-uses-project-workspace.e2e.test.ts`](../../../apps/cli-e2e/src/authoring-uses-project-workspace.e2e.test.ts)

## Evidence

Memory checks using contract, example (per-change).

The registered command tree is where an authoring route declares its project-workspace boundary and declines a scope selector, and it is reachable in process; the built-CLI refusals and the authored content they leave behind are bound evidence at apps/cli-e2e/src/authoring-uses-project-workspace.e2e.test.ts.

Only a real invocation shows a scope selector refused before the command runs and the authored extension landing in the selected project directory while a populated user workspace is left untouched.
