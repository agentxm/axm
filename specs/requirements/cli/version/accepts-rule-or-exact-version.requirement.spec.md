---
type: requirement-spec
id: cli_version_accepts-rule-or-exact-version
verification:
  - name: "Process checks in version-accepts-rule-or-exact-version.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/version-accepts-rule-or-exact-version.e2e.test.ts
---

# Version accepts a rule or exact semantic version in one bump slot

## Statement

The version command shall accept major, minor, patch, prerelease, or an exact semantic version in its required bump positional. Preview shall describe the same version without changing the workspace; apply shall change only the selected authored manifest version. The command shall reject set, ranges, unknown words, missing bumps, and extra version arguments as usage errors before reading invalid workspace settings.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A version is a promise about a specific release. Authors need to know which manifest they are revising.

### Origin

Established as `cli/version/accepts-rule-or-exact-version`.

- [`cli/version/refuses-invalid-or-unowned-targets`](refuses-invalid-or-unowned-targets.requirement.spec.md)

- [`apps/cli/src/root/version/command.ts`](../../../../apps/cli/src/root/version/command.ts)
- Supersedes `cli/version/argument-errors-offer-runnable-recovery`.

## Evidence

Process checks using example, decision-table (per-change).

A built CLI process establishes the published positional grammar, parser error precedence, preview purity, and applied manifest behavior.
