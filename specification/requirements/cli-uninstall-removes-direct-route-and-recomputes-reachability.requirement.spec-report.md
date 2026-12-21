---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/uninstall/removes-direct-route-and-recomputes-reachability.requirement.spec.md#uninstall-removes-direct-intent-and-keeps-state-another-desired-route-still-reaches"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Uninstall removes direct intent and keeps state another desired route still reaches

## Statement

When a directly desired extension is uninstalled, AXM shall remove its direct acquisition declaration while retaining MCP distribution and input preferences for connections still reached through a Pack, remove its resolution and verified acquired content when no other desired route reaches it, realize activation and owned outputs from the remaining desired routes, report retained state, preserve authored inventory, refuse and roll back when final owner readback finds a required retained native unit changed, and leave state outside the necessary dependency and shared-output closure untouched.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/removes-direct-route-and-recomputes-reachability`.

- Supersedes `cli/every-type-completes-the-shared-lifecycle`.

## Evidence

Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.

Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.

Drives every catalog extension type — including the mcp-server and pack types that cannot be sourced from a local package in memory — through authored creation, disable, enable, and uninstall in the real CLI process, proving preview purity, preview/apply agreement, native agent files, and lint-clean workspace state after each phase, and projects one MCP server's activation into every configured agent's native configuration.

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Acceptance platform checks in removes-direct-route-and-recomputes-reachability.test.ts](<../../packages/core/workspace-features/src/lifecycle/uninstall/removes-direct-route-and-recomputes-reachability.test.ts>)
- [Additional process checks in activation-lifecycle.e2e.test.ts](<../../apps/cli-e2e/src/activation-lifecycle.e2e.test.ts>)
- [Additional process checks in root-uninstall.e2e.test.ts](<../../apps/cli-e2e/src/root-uninstall.e2e.test.ts>)
- [Additional process checks in root-install.e2e.test.ts](<../../apps/cli-e2e/src/root-install.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/uninstall/removes-direct-route-and-recomputes-reachability.requirement.spec.md#uninstall-removes-direct-intent-and-keeps-state-another-desired-route-still-reaches>)
