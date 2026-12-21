---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/retains-all-native-kinds-from-git.requirement.spec.md#every-native-extension-kind-retains-its-git-package-at-the-source-address"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every native extension kind retains its Git package at the source address

## Statement

Installing any of the seven native extension kinds from Git shall retain its complete package at the source host, repository, and package path. Reusing a retained snapshot shall respect an explicitly requested Git ref and shall not select components outside the requested path. Distinct native kinds co-located at one package root shall share one accepted snapshot and retained directory in project and user scopes, preserve existing selections when adding another kind, and remove the package only after its final selected consumer is removed.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/retains-all-native-kinds-from-git`.

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](<extension-discovery-all-manifest-kinds-from-git-and-path.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Real local Git transport, package files, desired state, accepted lock state, and native outputs exercise every extension kind through the lifecycle boundary.

Compiled installation records two packages from a real Git repository. Preview and execution consume those declarations, with daemon requests counted for shared currency and empty selections.

## Verification

- [Acceptance platform checks in retains-all-native-kinds-from-git.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/retains-all-native-kinds-from-git.test.ts>)
- [Additional process checks in update-source-selection.e2e.test.ts](<../../apps/cli-e2e/src/update-source-selection.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/install/retains-all-native-kinds-from-git.requirement.spec.md#every-native-extension-kind-retains-its-git-package-at-the-source-address>)
