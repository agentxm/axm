---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/version/changes-only-the-authored-manifest-version.requirement.spec.md#version-changes-the-selected-authored-manifest-while-preserving-other-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Version changes the selected authored manifest while preserving other content

## Statement

When a person requests a supported version change for a workspace-authored extension, AXM shall update only that extension's manifest version to the requested semantic version, preserve other manifest fields and files, and leave bytes unchanged when the requested version is already current.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Less repeated explanation](<../jobs/make-an-agent-capable-of-applying-my-expertise.job.spec-report.md#less-repeated-explanation>)
- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A version is a promise about a specific release. Authors need to know which manifest they are revising.

### Origin

Established as `cli/version/changes-only-the-authored-manifest-version`.

- [`apps/cli/src/root/version/command.ts`](<../../apps/cli/src/root/version/command.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

The version write runs inside the workspace transaction the use case opens, so a real project directory shows which bytes moved: the one manifest field, and nothing else in the package, the settings, or the lockfile.

## Verification

- [Platform checks in changes-only-the-authored-manifest-version.test.ts](<../../packages/core/workspace-features/src/authoring/version/changes-only-the-authored-manifest-version.test.ts>)

## Related specifications

**Feature**

- [Prepare a skill](<../features/prepare-a-skill.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/version/changes-only-the-authored-manifest-version.requirement.spec.md#version-changes-the-selected-authored-manifest-while-preserving-other-content>)
