---
type: requirement-spec
id: cli_check_is-local-and-read-only
verification:
  - name: "Process checks in check-is-local-and-read-only.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/check-is-local-and-read-only.e2e.test.ts
---

# Local checks observe selected state without acquisition, repair or runtime execution

## Statement

When a local check assesses explicit subjects or all local subjects, AXM shall preserve domain state, perform no Registry assessment or credential refresh, acquire no missing content and execute no extension runtime, while reporting unresolved or incomplete selected evidence without a passing verdict.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

Startup update checks and telemetry are disabled in this isolated fixture; their separately owned delivery does not assess the Registry on behalf of check.

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/is-local-and-read-only`.

- [`docs/architecture/commands/overview.md`](../../../../docs/architecture/commands/overview.md)

## Evidence

Process checks using example (per-change).

Separate CLI processes observe a native workspace while an independent HTTP Registry records requests, protected-state snapshots detect domain writes, and an executable MCP fixture would leave a marker if run.
