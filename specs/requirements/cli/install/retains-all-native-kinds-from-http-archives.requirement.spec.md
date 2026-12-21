---
type: requirement-spec
id: cli_install_retains-all-native-kinds-from-http-archives
verification:
  - name: "Platform checks in retains-all-native-kinds-from-http-archives.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/retains-all-native-kinds-from-http-archives.test.ts
---

# Every native extension kind retains its HTTPS archive package at the source address

## Statement

HTTPS ZIP and tar installs shall retain complete packages for all seven native kinds, share a package root across co-located selections in project and user scopes until its final consumer is removed, restore a wholly absent root from an unambiguous named repeat using only the accepted artifact bytes, and advance those bytes only on explicit update.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/retains-all-native-kinds-from-http-archives`.

- [`extension-installability/source-family-policy-is-total`](../../extension-installability/source-family-policy-is-total.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Production HTTPS acquisition, package files, desired state, accepted lock state, and native outputs exercise every extension kind through the lifecycle boundary.
