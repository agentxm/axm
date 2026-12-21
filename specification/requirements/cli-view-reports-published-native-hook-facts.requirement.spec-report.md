---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/view/reports-published-native-hook-facts.requirement.spec.md#published-hook-inspection-reports-exact-version-facts-and-prospective-native-outcomes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Published Hook inspection reports exact version facts and prospective native outcomes

## Statement

Viewing a published Hook shall validate the selected version's immutable archive and report its native implementations and prospective agent output statuses through the shared resolver. It shall distinguish published static facts from native invocation evidence, refuse invalid manifests or integrity mismatches, and never execute package code.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reports-published-native-hook-facts`.

## Evidence

Platform checks using example, decision-table (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.

The compiled CLI warms a remote Hook archive cache, then refuses its content after current access is revoked while public metadata stays available; the independent HTTP journal observes verification-purpose traffic.

## Verification

- [Acceptance platform checks in reports-published-native-hook-facts.test.ts](<../../packages/core/workspace-features/src/inspection/view/reports-published-native-hook-facts.test.ts>)
- [Additional process checks in published-hook-access.e2e.test.ts](<../../apps/cli-e2e/src/published-hook-access.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/view/reports-published-native-hook-facts.requirement.spec.md#published-hook-inspection-reports-exact-version-facts-and-prospective-native-outcomes>)
