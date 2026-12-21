---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/import/creates-authored-extension-from-native-server.requirement.spec.md#a-native-mcp-connection-can-become-an-authored-extension"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A native MCP connection can become an authored extension

## Statement

Given one unmanaged native connection defined by an HTTP URL and optional non-secret literal headers, mcps import <name> <extension> shall create a workspace-authored MCP extension under the supplied fully qualified MCP name with the same URL and headers.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/import/creates-authored-extension-from-native-server`.

- Supersedes `cli/mcps/import/creates-authored-package-from-native-server`.

- [`apps/cli/src/root/mcps/import.ts`](<../../apps/cli/src/root/mcps/import.ts>)

- [`apps/cli-e2e/src/fork-import.e2e.test.ts`](<../../apps/cli-e2e/src/fork-import.e2e.test.ts>)

- [`cli/creation-uses-configured-workspace-ownership`](<cli-creation-uses-configured-workspace-ownership.requirement.spec-report.md>)

- [`cli/authoring-uses-project-workspace`](<cli-authoring-uses-project-workspace.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Reading the native definition, writing a schema-valid manifest under the supplied identity, and recording the workspace declaration are all decisions of the import use case; a real project directory observes each one without a built binary.

These examples verify conversion of connection configuration without contacting the remote MCP service or exercising credentials. To close this gap, add evidence under accepted transport and credential obligations when those additional conversion conditions are decided.

## Open questions

Which native transports and configuration fields beyond the represented HTTP URL and headers must extension conversion support without loss?

May a conversion replace an existing configured connection under the target name, and how should existing authored content be treated? The current configured-source transition is an observation, not a new fallback policy.

## Verification

- [Platform checks in creates-authored-extension-from-native-server.test.ts](<../../packages/core/workspace-features/src/authoring/import/creates-authored-extension-from-native-server.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/import/creates-authored-extension-from-native-server.requirement.spec.md#a-native-mcp-connection-can-become-an-authored-extension>)
