---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/uninstall/rejects-versioned-root-targets.requirement.spec.md#root-uninstall-requires-an-unversioned-extension-identity"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Root uninstall requires an unversioned extension identity

## Statement

Root uninstall shall accept an unversioned extension FQN. A supplied version or version constraint shall produce a usage error before workspace removal, explain the unversioned FQN grammar, and suggest the same extension without its version suffix.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/rejects-versioned-root-targets`.

## Evidence

Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.

Memory checks using decision-table (per-change).

## Verification

- [Acceptance memory checks in rejects-versioned-root-targets.test.ts](<../../packages/core/workspace-features/src/lifecycle/uninstall/rejects-versioned-root-targets.test.ts>)
- [Additional process checks in root-uninstall.e2e.test.ts](<../../apps/cli-e2e/src/root-uninstall.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/uninstall/rejects-versioned-root-targets.requirement.spec.md#root-uninstall-requires-an-unversioned-extension-identity>)
