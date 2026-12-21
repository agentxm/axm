---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/credentials/access-follows-work.requirement.spec.md#only-registry-work-and-authentication-require-credentials"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Only Registry work and authentication require credentials

## Statement

AXM shall leave stored sessions and workload exchange untouched during local operations, release checks and recovery suggestions, using only the credential evidence already obtained for the relevant Registry when offering sign-in guidance.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/credentials/access-follows-work`.

- [`cli/reads-carry-the-invocations-credential`](<cli-reads-carry-the-invocations-credential.requirement.spec-report.md>)

## Evidence

Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.

Memory checks using example (per-change).

The live authorization service observes per-origin evidence over a recording credential store. Compiled commands bind separate evidence for local operations.

## Verification

- [Acceptance memory checks in credential-access-follows-work.test.ts](<../../packages/supporting/registry-access/src/adapters/credential-access-follows-work.test.ts>)
- [Additional binary checks in binary-local-tracing.e2e.test.ts](<../../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/credentials/access-follows-work.requirement.spec.md#only-registry-work-and-authentication-require-credentials>)
