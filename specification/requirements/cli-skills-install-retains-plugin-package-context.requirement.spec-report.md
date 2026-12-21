---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/skills/install/retains-plugin-package-context.requirement.spec.md#selected-plugin-skills-retain-their-upstream-package-context"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Selected plugin skills retain their upstream package context

## Statement

When a consumer selects a skill from a supported plugin package, AXM shall retain the complete package and its relative layout unchanged, share that retained package among selected components until the last accepted binding is removed, add components at the accepted package snapshot even when the upstream selector advances, atomically install or update all selected consumers of the package while retaining disabled activation state and refusing disappearance of a selected component, activate only the selected skills, and preserve that skill's contained links to package resources outside its component directory. If the target filesystem cannot realize that package context without changing the payload, AXM shall report the unsupported activation and roll back the installation.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/retains-plugin-package-context`.

- [`docs/architecture/extensions/source-compatible-distribution.md`](<../../docs/architecture/extensions/source-compatible-distribution.md>)

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Platform checks in retains-plugin-package-context.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/skills/retains-plugin-package-context.test.ts>)

---

[View source](<../../specs/requirements/cli/skills/install/retains-plugin-package-context.requirement.spec.md#selected-plugin-skills-retain-their-upstream-package-context>)
