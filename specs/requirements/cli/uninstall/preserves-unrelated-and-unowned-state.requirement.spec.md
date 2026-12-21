---
type: requirement-spec
id: cli_uninstall_preserves-unrelated-and-unowned-state
verification:
  - name: "Acceptance platform checks in preserves-unrelated-and-unowned-state.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/uninstall/preserves-unrelated-and-unowned-state.test.ts
  - name: "Additional process checks in native-round-trip.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/native-round-trip.e2e.test.ts
  - name: "Additional process checks in command.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/command.e2e.test.ts
  - name: "Additional process checks in root-install.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/root-install.e2e.test.ts
---

# Uninstall preserves unrelated and unowned files

## Statement

When an extension is uninstalled, AXM shall preserve unrelated workspace files, unowned file artifacts, unselected native configuration, and the original local or workspace-authored source package. Explicit native cleanup shall withdraw only the captured MCP name or Hook registrations in configured agents and the selected scope.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Removing a selected extension can affect shared state. Other owners and surviving choices still depend on their own material.

### Origin

Established as `cli/uninstall/preserves-unrelated-and-unowned-state`.

- Supersedes `cli/every-type-completes-the-shared-lifecycle`.
- Supersedes `cli/mcps/uninstall/preserves-unowned-native-entries`.

## Evidence

Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.

Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.

Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.

Platform checks using decision-table, example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
