---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/packs/add/records-member-as-pack-dependency.requirement.spec.md#adding-an-installed-extension-to-an-authored-pack-records-it-as-a-pack-dependency"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Adding an installed extension to an authored pack records it as a pack dependency

## Statement

When a person adds a versioned installed extension to a workspace-authored pack, AXM shall record a dependency whose lower bound is the member’s accepted installed version, or its manifest version when workspace authored.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/add/records-member-as-pack-dependency`.

- Supersedes `cli/packs/authored-packs-expand-membership`.

## Evidence

Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.

Platform checks using example (per-change).

The version a dependency records is read from the workspace's own accepted resolution or authored manifest, and written into the pack manifest by the membership use case; a real project directory observes both sides.

## Verification

- [Acceptance platform checks in add-to-pack-records-member-as-pack-dependency.test.ts](<../../packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-records-member-as-pack-dependency.test.ts>)
- [Additional process checks in packs.e2e.test.ts](<../../apps/cli-e2e/src/packs.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/packs/add/records-member-as-pack-dependency.requirement.spec.md#adding-an-installed-extension-to-an-authored-pack-records-it-as-a-pack-dependency>)
