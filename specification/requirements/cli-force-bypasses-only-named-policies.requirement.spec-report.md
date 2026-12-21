---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/force-bypasses-only-named-policies.requirement.spec.md#override-flags-bypass-only-the-one-policy-they-name"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Override flags bypass only the one policy they name

## Statement

No command shall expose a bare --force flag; every override flag a command exposes shall name in its help text the one policy it bypasses, and a request carrying that flag shall bypass that policy while remaining subject to every other policy.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/force-bypasses-only-named-policies`.

## Evidence

Platform checks using contract, decision-table (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

## Verification

- [Platform checks in force-bypasses-only-named-policies.test.ts](<../../apps/cli/src/cli-flags/force-bypasses-only-named-policies.test.ts>)

---

[View source](<../../specs/requirements/cli/force-bypasses-only-named-policies.requirement.spec.md#override-flags-bypass-only-the-one-policy-they-name>)
