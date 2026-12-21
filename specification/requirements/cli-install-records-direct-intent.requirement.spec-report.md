---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/records-direct-intent.requirement.spec.md#install-records-the-extension-as-directly-desired-workspace-configuration"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Install records the extension as directly desired workspace configuration

## Statement

When a person installs an acquirable extension, the install shall record it in workspace settings as directly desired configuration; when an explicitly requested Pack's accepted member resolution no longer satisfies that member's effective constraint, the install shall change nothing and report the mismatch with every contributor, in the words sync states that fact, and the update route that accepts a satisfying resolution.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/records-direct-intent`.

- Supersedes `cli/install/direct-intent-recorded-and-realized`.
- Supersedes `cli/every-type-completes-the-shared-lifecycle`.

## Evidence

Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Acceptance platform checks in records-direct-intent.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/records-direct-intent.test.ts>)
- [Additional process checks in root-install.e2e.test.ts](<../../apps/cli-e2e/src/root-install.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/install/records-direct-intent.requirement.spec.md#install-records-the-extension-as-directly-desired-workspace-configuration>)
