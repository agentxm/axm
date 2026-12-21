---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/materializes-canonical-content.requirement.spec.md#installing-an-extension-places-its-source-content-in-the-workspace"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Installing an extension places its source content in the workspace

## Statement

When a person installs an acquirable extension, the install shall materialize the extension's canonical content inside the workspace's managed extension tree.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/materializes-canonical-content`.

- Supersedes `cli/install/direct-intent-recorded-and-realized`.
- Supersedes `cli/every-type-completes-the-shared-lifecycle`.

## Evidence

Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Acceptance platform checks in materializes-canonical-content.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/materializes-canonical-content.test.ts>)
- [Additional process checks in root-install.e2e.test.ts](<../../apps/cli-e2e/src/root-install.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/install/materializes-canonical-content.requirement.spec.md#installing-an-extension-places-its-source-content-in-the-workspace>)
