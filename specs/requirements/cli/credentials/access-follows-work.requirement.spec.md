---
type: requirement-spec
id: cli_credentials_access-follows-work
verification:
  - name: "Acceptance memory checks in credential-access-follows-work.test.ts"
    source: ../../../../packages/supporting/registry-access/src/adapters/credential-access-follows-work.test.ts
  - name: "Additional binary checks in binary-local-tracing.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts
---

# Only Registry work and authentication require credentials

## Statement

AXM shall leave stored sessions and workload exchange untouched during local operations, release checks and recovery suggestions, using only the credential evidence already obtained for the relevant Registry when offering sign-in guidance.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/credentials/access-follows-work`.

- [`cli/reads-carry-the-invocations-credential`](../reads-carry-the-invocations-credential.requirement.spec.md)

## Evidence

Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.

Memory checks using example (per-change).

The live authorization service observes per-origin evidence over a recording credential store. Compiled commands bind separate evidence for local operations.
