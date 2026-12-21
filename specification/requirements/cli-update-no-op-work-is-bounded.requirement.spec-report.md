---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/no-op-work-is-bounded.requirement.spec.md#unchanged-update-avoids-native-observations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unchanged update avoids native observations

## Statement

For unchanged selections of any size, update and preview shall share one HTTP index read per source and reader in each resolution phase, acquire no source content except the reads required to compare HTTP sources without sufficient identity metadata, perform no installation, repair, native output inspection or instruction tree walk, and write no workspace state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/no-op-work-is-bounded`.

- [`cli/update/settles-current-entries-before-apply`](<cli-update-settles-current-entries-before-apply.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production planning, validation and settlement services run over a native temporary workspace installed from a file Registry; a recording filesystem beneath every service observes each write by path, and listings of a dedicated directory count physical walks independently of the instruction work observer.

The transition lock still writes its holder file, so the evidence counts writes by the paths the statement names rather than every write call. To close this gap, taking the workspace lock no longer writes a file.

## Open questions

If maintainers retain the absolute ban on source content reads for unchanged selections, how should update report that currency cannot be established for an HTTP source without identity metadata?

## Verification

- [Platform checks in no-op-work-is-bounded.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/no-op-work-is-bounded.test.ts>)

## Related specifications

**Quality attribute**

- [Performance](<../quality/performance/performance.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/update/no-op-work-is-bounded.requirement.spec.md#unchanged-update-avoids-native-observations>)
