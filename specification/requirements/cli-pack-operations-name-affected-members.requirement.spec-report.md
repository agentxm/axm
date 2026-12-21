---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/pack-operations-name-affected-members.requirement.spec.md#pack-changes-distinguish-membership-edits-extension-removals-and-retained-extensions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack changes distinguish membership edits, extension removals and retained extensions

## Statement

Preview and successful completion shall count each extension a pack closure changes once by the change it makes, whether the command selected it or a pack reached it, count a shared member only once, count the members a membership edit or withdrawal affects separately from the pack, name the affected packs and members, and explain which remaining packs require an extension that an uninstall keeps.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/pack-operations-name-affected-members`.

- [`cli/uninstall/removes-direct-route-and-recomputes-reachability`](<cli-uninstall-removes-direct-route-and-recomputes-reachability.requirement.spec-report.md>)

## Evidence

Memory checks using example, decision-table (per-change).

The count and the identities visible in human output depend on the planned and settled artifacts. Reachability and actual withdrawals belong to the uninstall feature.

## Verification

- [Memory checks in pack-operations-name-affected-members.test.ts](<../../apps/cli/src/pack-operations-name-affected-members.test.ts>)

---

[View source](<../../specs/requirements/cli/pack-operations-name-affected-members.requirement.spec.md#pack-changes-distinguish-membership-edits-extension-removals-and-retained-extensions>)
