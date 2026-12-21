---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/version/accepts-rule-or-exact-version.requirement.spec.md#version-accepts-a-rule-or-exact-semantic-version-in-one-bump-slot"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Version accepts a rule or exact semantic version in one bump slot

## Statement

The version command shall accept major, minor, patch, prerelease, or an exact semantic version in its required bump positional. Preview shall describe the same version without changing the workspace; apply shall change only the selected authored manifest version. The command shall reject set, ranges, unknown words, missing bumps, and extra version arguments as usage errors before reading invalid workspace settings.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A version is a promise about a specific release. Authors need to know which manifest they are revising.

### Origin

Established as `cli/version/accepts-rule-or-exact-version`.

- [`cli/version/refuses-invalid-or-unowned-targets`](<cli-version-refuses-invalid-or-unowned-targets.requirement.spec-report.md>)

- [`apps/cli/src/root/version/command.ts`](<../../apps/cli/src/root/version/command.ts>)
- Supersedes `cli/version/argument-errors-offer-runnable-recovery`.

## Evidence

Process checks using example, decision-table (per-change).

A built CLI process establishes the published positional grammar, parser error precedence, preview purity, and applied manifest behavior.

## Verification

- [Process checks in version-accepts-rule-or-exact-version.e2e.test.ts](<../../apps/cli-e2e/src/version-accepts-rule-or-exact-version.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/version/accepts-rule-or-exact-version.requirement.spec.md#version-accepts-a-rule-or-exact-semantic-version-in-one-bump-slot>)
