---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/export/creates-safe-native-bundle.requirement.spec.md#native-hook-export-preserves-a-self-contained-implementation-without-private-configuration"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native Hook export preserves a self-contained implementation without private configuration

## Statement

Export shall create a new native bundle using the projection serializer for an explicitly selected implementation, preserve declared runtime resources and package provenance, and omit AXM ownership and consumer state. It shall refuse configuration-dependent commands, absolute workstation arguments, unsafe or occupied destinations, and content changed after preparation.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

The exported commands run with the bundle root as their working directory; export does not activate them in a native host.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/export/creates-safe-native-bundle`.

## Evidence

Platform checks using example, decision-table (per-change).

The production exporter and native importer run on an isolated filesystem, observing source bytes, exported protocol fields, destination collisions and unchanged preview state.

## Verification

- [Platform checks in exports-self-contained-native-bundles.test.ts](<../../packages/core/workspace-features/src/authoring/hooks/exports-self-contained-native-bundles.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/export/creates-safe-native-bundle.requirement.spec.md#native-hook-export-preserves-a-self-contained-implementation-without-private-configuration>)
