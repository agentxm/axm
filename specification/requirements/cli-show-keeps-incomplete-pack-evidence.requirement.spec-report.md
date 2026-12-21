---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/show/keeps-incomplete-pack-evidence.requirement.spec.md#incomplete-pack-observations-retain-justified-local-facts"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Incomplete Pack observations retain justified local facts

## Statement

When a configured Pack manifest is absent or malformed, local inspection shall retain established identity, declarations, editing authority and accepted facts while reporting incomplete membership and observation coverage.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/show/keeps-incomplete-pack-evidence`.

## Evidence

Platform checks using example (per-change).

Production workspace services observe a damaged authored Pack manifest without acquiring or rewriting content.

## Verification

- [Platform checks in local-inspection-keeps-incomplete-pack-evidence.test.ts](<../../packages/core/workspace-features/src/inspection/show/local-inspection-keeps-incomplete-pack-evidence.test.ts>)

---

[View source](<../../specs/requirements/cli/show/keeps-incomplete-pack-evidence.requirement.spec.md#incomplete-pack-observations-retain-justified-local-facts>)
