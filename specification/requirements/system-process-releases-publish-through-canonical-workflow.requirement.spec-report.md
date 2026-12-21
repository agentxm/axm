---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/releases-publish-through-canonical-workflow.requirement.spec.md#one-automated-workflow-publishes-releases"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# One automated workflow publishes releases

## Statement

Release artifacts shall be published only by the canonical publish.yml workflow, automatically after a successful dispatched release-verification CI run for the exact merged revision or through its explicit recovery, current-main preview, and exact branch-preview modes, and no other workflow shall publish release artifacts.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

Publishing credentials are available only to the canonical workflow, so no manual or external path can publish release artifacts.

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/releases-publish-through-canonical-workflow`.

## Evidence

Repository checks using contract (per-change).

Only the committed workflow files show which workflow publishes releases, what triggers it, and that no other workflow does.

## Verification

- [Repository checks in releases-publish-through-canonical-workflow.test.ts](<../../scripts/releases-publish-through-canonical-workflow.test.ts>)

---

[View source](<../../specs/requirements/system/process/releases-publish-through-canonical-workflow.requirement.spec.md#one-automated-workflow-publishes-releases>)
