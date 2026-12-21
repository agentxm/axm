---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/authoring/refuses-incompatible-native-readers-before-source-publication.requirement.spec.md#authored-content-is-preflighted-against-native-co-readers-before-publication"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Authored content is preflighted against native co-readers before publication

## Statement

Before creating, forking, or adopting enabled Hook, Rule, or Knowledge content, AXM shall validate the complete proposed native projection against each configured applicable reader of its physical file and shall refuse incompatible projections without changing source content, canonical content, settings, or accepted resolutions.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/authoring/refuses-incompatible-native-readers-before-source-publication`.

- [`cli/install/preserves-unrelated-and-unowned-state`](<cli-install-preserves-unrelated-and-unowned-state.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table (per-change).

Real staged packages and physical aliases expose whether validation precedes publication or source movement.

## Verification

- [Platform checks in refuses-incompatible-native-readers-before-source-publication.test.ts](<../../packages/core/workspace-features/src/authoring/refuses-incompatible-native-readers-before-source-publication.test.ts>)

---

[View source](<../../specs/requirements/cli/authoring/refuses-incompatible-native-readers-before-source-publication.requirement.spec.md#authored-content-is-preflighted-against-native-co-readers-before-publication>)
