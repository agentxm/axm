---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/settings-select-default-registry.requirement.spec.md#settings-select-one-default-registry"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Settings select one default Registry

## Statement

AXM shall select one effective default Registry from project settings, then user settings, then the built-in AgentXM source, and an explicit Registry only by a configured source name or an http(s) origin; shall treat a malformed settings document, an invalid, reserved, or duplicate source name, an unknown selected source, or a Registry location that is not an http(s) origin or a file URL as a typed failure naming the settings that caused it, never selecting another Registry; and shall read and validate that selection only when a command first needs a Registry.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Extension adoption](<../goals.md#extension-adoption>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/settings-select-default-registry`.

- [`apps/cli/help/topics/settings.md`](<../../apps/cli/help/topics/settings.md>)

- [`apps/cli/src/runtime.ts`](<../../apps/cli/src/runtime.ts>)

- [`packages/core/workspace-kernel/src/workspace-state/workspace/registry-selection.ts`](<../../packages/core/workspace-kernel/src/workspace-state/workspace/registry-selection.ts>)

- [`extension-identity/registry-endpoints-have-one-meaning`](<extension-identity-registry-endpoints-have-one-meaning.requirement.spec-report.md>)
- Supersedes `cli/environment-selects-built-in-extension-source`.

- Supersedes `cli/environment-selects-registry-services`.

## Evidence

Platform checks using example, decision-table (per-change).

The composition root reads real project and user settings through the production document loaders; built-CLI authentication, non-Registry commands, and publish rows are bound evidence for the process boundary.

Only a real invocation against a controlled HTTP origin shows the settings-selected default Registry reaching the wire, an invalid selection being refused before any credential is read or request leaves the process, and a file Registry refusing lifecycle and authentication commands.

The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.

## Verification

- [Acceptance platform checks in settings-select-default-registry.test.ts](<../../apps/cli/src/settings-select-default-registry.test.ts>)
- [Additional process checks in registry-service-origin.e2e.test.ts](<../../apps/cli-e2e/src/registry-service-origin.e2e.test.ts>)
- [Additional process checks in workspace-registry-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/settings-select-default-registry.requirement.spec.md#settings-select-one-default-registry>)
