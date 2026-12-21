---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/uninstall/is-idempotent.requirement.spec.md#uninstalling-an-extension-the-workspace-does-not-desire-is-a-safe-no-op"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Uninstalling an extension the workspace does not desire is a safe no-op

## Statement

When uninstall targets an extension or MCP connection absent from desired state, it shall report a no-op and shall change no configuration, resolution, canonical content, or agent projection. Equivalent literal selectors shall name the same local subject in the no-op result.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/is-idempotent`.

- [`cli/mcps/inline-lifecycle-is-idempotent`](<cli-mcps-inline-lifecycle-is-idempotent.requirement.spec-report.md>)

## Evidence

Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.

Platform checks using decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Acceptance platform checks in is-idempotent.test.ts](<../../packages/core/workspace-features/src/lifecycle/uninstall/is-idempotent.test.ts>)
- [Additional process checks in root-uninstall.e2e.test.ts](<../../apps/cli-e2e/src/root-uninstall.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/uninstall/is-idempotent.requirement.spec.md#uninstalling-an-extension-the-workspace-does-not-desire-is-a-safe-no-op>)
