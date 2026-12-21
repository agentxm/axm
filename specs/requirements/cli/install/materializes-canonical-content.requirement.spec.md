---
type: requirement-spec
id: cli_install_materializes-canonical-content
verification:
  - name: "Acceptance platform checks in materializes-canonical-content.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/materializes-canonical-content.test.ts
  - name: "Additional process checks in root-install.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/root-install.e2e.test.ts
---

# Installing an extension places its source content in the workspace

## Statement

When a person installs an acquirable extension, the install shall materialize the extension's canonical content inside the workspace's managed extension tree.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)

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
