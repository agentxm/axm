---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/outcomes-distinguish-unresolved-uploads.requirement.spec.md#publication-results-distinguish-confirmed-failed-blocked-pending-and-unresolved-work"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication results distinguish confirmed, failed, blocked, pending and unresolved work

## Statement

When publication does not confirm every selected candidate — failing in part or entirely, or being interrupted — AXM shall report each candidate according to the available evidence, retain acknowledged independent successes, block dependents of failed uploads, distinguish unattempted work from dispatched uploads with unknown outcomes, never resolve a run that confirms no publication as a success, and provide credential-free recovery for the unfinished selection.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/outcomes-distinguish-unresolved-uploads`.

- [`apps/cli/src/root/publish/command.test.ts`](<../../apps/cli/src/root/publish/command.test.ts>)

- [`packages/core/workspace-features/src/publishing/settlement.test.ts`](<../../packages/core/workspace-features/src/publishing/settlement.test.ts>)

## Evidence

Platform checks using example, contract (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

The compiled CLI uses its production five-minute publication deadline over a real socket. The server commits but never answers the PUT; independent arrival and publication journals distinguish readback settlement from replay.

How the unresolved run reads to a person — the rendered lines that name each candidate's unknown settlement and never say a publication happened — and the exit status that run leaves are the application's mapping of this outcome, not the outcome itself, so they are not observed here. To close this gap, the CLI owns evidence, beside its publish view and exit mapping, that an unsettled run renders every unresolved candidate without reporting a publication and exits with the reported-problems code.

## Verification

- [Acceptance platform checks in outcomes-distinguish-unresolved-uploads.test.ts](<../../packages/core/workspace-features/src/publishing/settlement/outcomes-distinguish-unresolved-uploads.test.ts>)
- [Additional process checks in publication-timeout.e2e.test.ts](<../../apps/cli-e2e/src/publication-timeout.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/outcomes-distinguish-unresolved-uploads.requirement.spec.md#publication-results-distinguish-confirmed-failed-blocked-pending-and-unresolved-work>)
