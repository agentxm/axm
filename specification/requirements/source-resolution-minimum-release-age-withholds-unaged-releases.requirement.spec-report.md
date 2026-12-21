---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/source-resolution/minimum-release-age-withholds-unaged-releases.requirement.spec.md#resolution-withholds-a-release-that-has-not-aged-unless-it-has-an-exception"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Resolution withholds a release that has not aged, unless it has an exception

## Statement

All release-age evaluations in one prepared candidate, including its child plans, shall use one cutoff. A previously accepted release admitted by the request may remain selected while it ages under the same publisher binding and shall never be reported as its own holdback. A Registry Pack exclusion applies to the members resolved through that Pack. A resolution shall never let an exception or a previously accepted version admit a release that its version request — `*` when absent — would not select, when it selects a release without an explicit version request it shall withhold a candidate that has not reached the configured minimum release age unless that candidate's identity matches a declared exception, and every withheld and every excepted candidate shall be reported with its eligibility time and, when excepted, its exception cause and scope.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

A held release is refused before anything is written: cli/mutations-are-closure-atomic owns that a refused closure leaves the workspace unchanged, and cli/withheld-releases-name-recovery-from-the-emitting-command owns the wording and recovery routes the refusal names.

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `source-resolution/minimum-release-age-withholds-unaged-releases`.

## Evidence

Platform checks using decision-table, example (per-change).

Production release-age configuration reads real project and user settings through native workspace services; candidate time and Registry responses remain controlled.

## Verification

- [Platform checks in minimum-release-age-withholds-unaged-releases.test.ts](<../../packages/core/workspace-kernel/src/resolution/release-age/minimum-release-age-withholds-unaged-releases.test.ts>)

---

[View source](<../../specs/requirements/source-resolution/minimum-release-age-withholds-unaged-releases.requirement.spec.md#resolution-withholds-a-release-that-has-not-aged-unless-it-has-an-exception>)
