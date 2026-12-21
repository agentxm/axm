---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/retains-all-native-kinds-from-http-archives.requirement.spec.md#every-native-extension-kind-retains-its-https-archive-package-at-the-source-address"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every native extension kind retains its HTTPS archive package at the source address

## Statement

HTTPS ZIP and tar installs shall retain complete packages for all seven native kinds, share a package root across co-located selections in project and user scopes until its final consumer is removed, restore a wholly absent root from an unambiguous named repeat using only the accepted artifact bytes, and advance those bytes only on explicit update.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/retains-all-native-kinds-from-http-archives`.

- [`extension-installability/source-family-policy-is-total`](<extension-installability-source-family-policy-is-total.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Production HTTPS acquisition, package files, desired state, accepted lock state, and native outputs exercise every extension kind through the lifecycle boundary.

## Verification

- [Platform checks in retains-all-native-kinds-from-http-archives.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/retains-all-native-kinds-from-http-archives.test.ts>)

---

[View source](<../../specs/requirements/cli/install/retains-all-native-kinds-from-http-archives.requirement.spec.md#every-native-extension-kind-retains-its-https-archive-package-at-the-source-address>)
