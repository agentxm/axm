---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/machine-output/publishes-route-result-schemas.requirement.spec.md#offline-discovery-publishes-complete-stdout-schemas-for-every-supported-contract"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Offline discovery publishes complete stdout schemas for every supported contract

## Statement

AXM shall publish offline command stdout contracts through axm schema with concise outlines, declared dotted and array-element field lookup preserving alternatives, standalone JSON Schema exports with only reachable local references, complete ordinary result and generic error and formatter alternatives, explicit credential or unavailable external-schema refusal, finite self-discovery, and the unfrozen diagnostic-record exception.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/machine-output/publishes-route-result-schemas`.

## Evidence

Memory checks using contract, example (per-change).

Real commands prove passive schema discovery against empty and malformed project/user state, reserved credential refusal, and that an exported whole-stdout contract validates the actual scalar Registry result.

The shipped schema validates captured full stdout and rejects a changed envelope and undeclared field; supporting coverage assertions ensure formatter documents and errors cannot substitute for an observed domain result.

A controlled HTTP Registry acknowledges actual token and lifecycle requests, while the built CLI emits independently asserted results that the shared harness validates against its discovered whole-stdout schemas.

## Verification

- [Acceptance memory checks in machine-output-schemas.test.ts](<../../apps/cli/src/machine-output-schemas.test.ts>)
- [Additional process checks in schema-ignores-workspace-state.e2e.test.ts](<../../apps/cli-e2e/src/schema-ignores-workspace-state.e2e.test.ts>)
- [Additional process checks in wire-contract-evidence.e2e.test.ts](<../../apps/cli-e2e/src/wire-contract-evidence.e2e.test.ts>)
- [Additional process checks in wire-remote-adapters.e2e.test.ts](<../../apps/cli-e2e/src/wire-remote-adapters.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/machine-output/publishes-route-result-schemas.requirement.spec.md#offline-discovery-publishes-complete-stdout-schemas-for-every-supported-contract>)
