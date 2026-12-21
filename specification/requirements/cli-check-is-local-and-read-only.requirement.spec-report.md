---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/check/is-local-and-read-only.requirement.spec.md#local-checks-observe-selected-state-without-acquisition-repair-or-runtime-execution"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local checks observe selected state without acquisition, repair or runtime execution

## Statement

When a local check assesses explicit subjects or all local subjects, AXM shall preserve domain state, perform no Registry assessment or credential refresh, acquire no missing content and execute no extension runtime, while reporting unresolved or incomplete selected evidence without a passing verdict.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

Startup update checks and telemetry are disabled in this isolated fixture; their separately owned delivery does not assess the Registry on behalf of check.

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/is-local-and-read-only`.

- [`docs/architecture/commands/overview.md`](<../../docs/architecture/commands/overview.md>)

## Evidence

Process checks using example (per-change).

Separate CLI processes observe a native workspace while an independent HTTP Registry records requests, protected-state snapshots detect domain writes, and an executable MCP fixture would leave a marker if run.

## Verification

- [Process checks in check-is-local-and-read-only.e2e.test.ts](<../../apps/cli-e2e/src/check-is-local-and-read-only.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/check/is-local-and-read-only.requirement.spec.md#local-checks-observe-selected-state-without-acquisition-repair-or-runtime-execution>)
