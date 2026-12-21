---
type: concept-spec
---

# Accepted resolution

## Purpose

Let people reproduce a known setup even when a source later offers different versions.

## State

Each accepted sourced extension has a source and content identity. The workspace retains a choice separately from the files presented to agents.

### Invariants

An accepted resolution records content identity. It cannot create a new declaration by itself.

## Actions

### Accept content

After a successful acquisition, retain the source and exact content the workspace chose.

### Restore the selection

Use the recorded resolution to reproduce the declared capability. Report unavailable content without substituting an unrelated version.

## Operational principles

I accept a published skill. Its author publishes a newer version. Reproducing my setup can still use the version I accepted. Taking the newer version requires a separate update decision.

## Related specifications

[Record an accepted resolution](../requirements/cli/install/records-accepted-resolution.requirement.spec.md) and [preserve it during reconciliation](../requirements/cli/sync/preserves-configuration-and-resolutions.requirement.spec.md).
