---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/homebrew-checks-availability-once.requirement.spec.md#homebrew-checks-selected-version-availability-once"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Homebrew checks selected-version availability once

## Statement

When a Homebrew-owned installation requires mutation, upgrade shall perform at most one explicit metadata refresh and one formula query, then either proceed on an exact match or stop without polling for publication.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/homebrew-checks-availability-once`.

- [`cli/upgrade/installer-availability-gates-mutation`](<cli-upgrade-installer-availability-gates-mutation.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in homebrew-checks-availability-once.test.ts](<../../apps/cli/src/root/upgrade/homebrew-checks-availability-once.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/homebrew-checks-availability-once.requirement.spec.md#homebrew-checks-selected-version-availability-once>)
