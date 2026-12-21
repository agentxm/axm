---
generated_by: dotspec
type: concept-spec-report
source: "../../specs/concepts/resolution.concept.spec.md#accepted-resolution"
---
[AXM](<../axm.system.spec-report.md>) › [Concepts](<../axm.system.spec-report.md#concepts>)

# Accepted resolution

## Purpose

Let people reproduce a known setup even when a source later offers different versions.

## State

Each accepted sourced extension has a source and content identity. The workspace retains a choice separately from the files presented to agents.

### Invariants

An accepted resolution records content identity. It cannot create a new declaration by itself.

## Actions

[Accept content](<#accept-content>) · [Restore the selection](<#restore-the-selection>)

### Accept content

<!-- dotspec-doc {"type":"concept-action-spec-report","documents":"../../specs/concepts/resolution.concept.spec.md#accept-content"} -->

After a successful acquisition, retain the source and exact content the workspace chose.

### Restore the selection

<!-- dotspec-doc {"type":"concept-action-spec-report","documents":"../../specs/concepts/resolution.concept.spec.md#restore-the-selection"} -->

Use the recorded resolution to reproduce the declared capability. Report unavailable content without substituting an unrelated version.

## Operational principles

I accept a published skill. Its author publishes a newer version. Reproducing my setup can still use the version I accepted. Taking the newer version requires a separate update decision.

## Related specifications

[Record an accepted resolution](<../requirements/cli-install-records-accepted-resolution.requirement.spec-report.md>) and [preserve it during reconciliation](<../requirements/cli-sync-preserves-configuration-and-resolutions.requirement.spec-report.md>).

**Used as**

- [Workspace selections](<../concept-uses/workspace-selections.concept-use.spec-report.md>)

---

[View source](<../../specs/concepts/resolution.concept.spec.md#accepted-resolution>)
