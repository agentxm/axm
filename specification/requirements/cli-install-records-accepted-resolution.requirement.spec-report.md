---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/records-accepted-resolution.requirement.spec.md#install-records-the-accepted-resolution-in-the-lockfile"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Install records the accepted resolution in the lockfile

## Statement

When a person installs an acquirable extension, the install shall record the extension's accepted resolution, including its source and content identity, in the workspace lockfile.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Fewer unexpected changes](<../jobs/bring-a-new-capability-into-my-work.job.spec-report.md#fewer-unexpected-changes>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/records-accepted-resolution`.

- Supersedes `cli/install/direct-intent-recorded-and-realized`.
- Supersedes `cli/every-type-completes-the-shared-lifecycle`.

## Evidence

Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Acceptance platform checks in records-accepted-resolution.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/records-accepted-resolution.test.ts>)
- [Additional process checks in root-install.e2e.test.ts](<../../apps/cli-e2e/src/root-install.e2e.test.ts>)

## Related specifications

**Feature**

- [Review and install extensions](<../features/review-and-install-extensions.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/install/records-accepted-resolution.requirement.spec.md#install-records-the-accepted-resolution-in-the-lockfile>)
