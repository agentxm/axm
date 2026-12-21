---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/import/extension-enablement-is-explicit.requirement.spec.md#imported-extensions-are-enabled-only-by-an-explicit-request"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Imported extensions are enabled only by an explicit request

## Statement

The --enable option of mcps import shall enable the converted extension when supplied and leaving it disabled when omitted.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/import/extension-enablement-is-explicit`.

- Supersedes `cli/mcps/import/package-enablement-is-explicit`.

- [`apps/cli/src/root/mcps/import.ts`](<../../apps/cli/src/root/mcps/import.ts>)

- `apps/cli-e2e/src/mcp-adoption-and-import-are-distinct.e2e.test.ts`

- [`apps/cli-e2e/src/fork-import.e2e.test.ts`](<../../apps/cli-e2e/src/fork-import.e2e.test.ts>)

- [`cli/mcps/projects-to-every-configured-agent`](<cli-mcps-projects-to-every-configured-agent.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Activation is carried on the conversion request and settled by the import use case: a real project directory shows the persisted declaration and the native configurations the conversion reconciled, without a built binary.

## Verification

- [Platform checks in extension-enablement-is-explicit.test.ts](<../../packages/core/workspace-features/src/authoring/import/extension-enablement-is-explicit.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/import/extension-enablement-is-explicit.requirement.spec.md#imported-extensions-are-enabled-only-by-an-explicit-request>)
