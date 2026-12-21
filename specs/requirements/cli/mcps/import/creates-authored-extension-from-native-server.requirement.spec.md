---
type: requirement-spec
id: cli_mcps_import_creates-authored-extension-from-native-server
verification:
  - name: "Platform checks in creates-authored-extension-from-native-server.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/import/creates-authored-extension-from-native-server.test.ts
---

# A native MCP connection can become an authored extension

## Statement

Given one unmanaged native connection defined by an HTTP URL and optional non-secret literal headers, mcps import <name> <extension> shall create a workspace-authored MCP extension under the supplied fully qualified MCP name with the same URL and headers.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/import/creates-authored-extension-from-native-server`.

- Supersedes `cli/mcps/import/creates-authored-package-from-native-server`.

- [`apps/cli/src/root/mcps/import.ts`](../../../../../apps/cli/src/root/mcps/import.ts)

- [`apps/cli-e2e/src/fork-import.e2e.test.ts`](../../../../../apps/cli-e2e/src/fork-import.e2e.test.ts)

- [`cli/creation-uses-configured-workspace-ownership`](../../creation-uses-configured-workspace-ownership.requirement.spec.md)

- [`cli/authoring-uses-project-workspace`](../../authoring-uses-project-workspace.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Reading the native definition, writing a schema-valid manifest under the supplied identity, and recording the workspace declaration are all decisions of the import use case; a real project directory observes each one without a built binary.

These examples verify conversion of connection configuration without contacting the remote MCP service or exercising credentials. To close this gap, add evidence under accepted transport and credential obligations when those additional conversion conditions are decided.

## Open questions

Which native transports and configuration fields beyond the represented HTTP URL and headers must extension conversion support without loss?

May a conversion replace an existing configured connection under the target name, and how should existing authored content be treated? The current configured-source transition is an observation, not a new fallback policy.
