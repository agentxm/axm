---
type: Architecture
status: stable
description: How AXM advances or rematerializes an existing extension resolution.
depends-on:
  - ./overview.md
  - ../workspace/lockfile.md
  - ../workspace/invariants.md
  - ../workspace/sources.md
  - ../workspace/execution.md
---

# Update

`axm update` resolves changes to selected extensions within the workspace's
declared constraints. Reinstall explicitly reacquires accepted content.

## Responsibilities

Update has three distinct forms:

- updating without a constraint advances the accepted resolution within existing
  workspace configuration;
- updating with a constraint changes that durable constraint and resolves the
  affected extensions as one operation; and
- `--reinstall` reacquires the accepted external resolution without changing
  version intent.

An accepted Registry version that the effective constraint does not admit — for
example a prerelease under a declaration without a range, which admits what `*`
admits — blocks sync and restoration until an explicit update accepts the
newest admitted version, even when that version is lower.

A targeted update classifies the complete desired graph before consulting the
Registry. Direct-only targets update through their direct declaration.
Pack-only targets update as one member-scoped pack transition and never acquire
a direct settings entry. Combined targets retain direct authority while every
owning pack constraint remains a guard. When several packs own a member, the
candidate must satisfy their constraint intersection.

Absent, disabled, workspace-authored, bundled, incomplete, and
constraint-conflicted targets stop before Registry lookup. A bundled official
skill remains under the authority of the running executable and directs
recovery to the embedded bundled-install flow rather than silently becoming a
Registry installation. An explicit version range on a pack-only target also
stops because accepting it would create new direct intent; update the owning
pack declaration instead. Preview and apply expose the same ownership,
activation, authority, owning packs, effective constraint, member closure,
expected state effects, and blocker facts in human and structured output.

Apply revalidates those authority facts inside the workspace transaction. A
changed settings entry, owning pack, manifest identity, accepted pack evidence,
or constraint aborts the stale plan before the member step runs. The member
resolution, canonical content, and managed outputs then commit together or roll
back together, while owner pack roots and manifests remain unchanged.

## Selected changes

Root and typed updates use the same [source policy](../workspace/sources.md).
A root target identifies a subject on the desired graph. In a typed sweep,
positional names and globs form a union. Intersect it with the explicit
`--source` selector, when supplied. Bind the selector once and retain each
matching enabled declaration once. Only then expand the work required by
Packs, dependencies and shared owners. Preview and apply use that closure.
They retain selection errors, source failures, publisher evidence, release-age
holdbacks, and reports of newer tags for pinned Git selections.

`list --outdated` answers which installed subjects are behind, including a
newer matching release held by age policy. A held release carries its
eligibility time. If a less recent permitted update also exists, report that
choice alongside the holdback. Keep unavailable assessments visible as
unknown. This inspection requests metadata only. Update preview additionally
determines whether the selected work can proceed.

A unit is unchanged when the selected intent and accepted resolution need
no transition. Equal versions can still hide a changed constraint, source,
component binding, dependency, owner, or exposure. An unchanged unit makes
no claim about uninspected files or native registrations. [Sync](sync.md)
owns reconciliation. Use `axm check` or [lint](lint.md) for diagnostics.

For a material change, follow both the old and proposed relationships.
Include withdrawn members, disabled consumers of a replaced package, aliases,
direct and Pack ownership, and unchanged contributors to affected shared
outputs. This applies equally to MCP connections and Packs containing them.
A changed operation that exposes or rewrites a registration must inspect it
and obtain the required [execution approval](../workspace/execution.md#external-execution-and-current-registry-access).
Unrelated install-time diagnostics and repairs stay outside the update.

A workspace sweep plans selected packs that share a member as one group,
against the same proposed graph, because one member resolution has to satisfy
every constraint on it. A group whose constraints cannot be satisfied together
is refused before it writes anything, and the refusal names every selected pack
it prevented alongside the constraints that decided it. Packs that share no
member belong to different groups, so a refusal in one leaves the others free
to settle and their committed work stands. A contradiction between declared
constraints is a choice to make, not a step to repeat: the report points at the
declarations that disagree rather than implying that rerunning the sweep or
running sync would settle them.

Inline MCP connections have no package to update or reinstall. Workspace
and typed sweeps, globs and source filters exclude them before planning.
They contribute no operation units, progress or counts in preview or apply.

When a caller explicitly names an inline connection with `mcps update`,
AXM explains that the definition lives in `axm.json` and directs the caller
to edit it and run [sync](sync.md). That selection succeeds without a source
lookup or mutation, including with `--reinstall`. Package selections in the
same request retain their own outcomes.

## Reinstall

`--reinstall` uses the exact immutable identity in the authoritative lockfile.
It preserves durable constraints and Pack ownership. Reinstalling a Pack
includes its accepted members in reacquisition and publisher-trust review.
Current authorization and publisher checks cannot authorize different bytes.
[Installed package recovery](../workspace/lockfile.md#installed-package-recovery)
protects uncertain contents during both updates and reinstalls.

## Non-responsibilities

Update does not broaden a constraint unless the user supplies one, reinterpret
local drift as workspace authorship, change unrelated resolutions, or bypass
accepted-lock, ownership, stale-plan, locking, and rollback requirements.

## Specifications

The `cli/update/*` specifications own update's binding obligations — advancing
the accepted resolution within durable intent
(`cli/update/advances-resolution-within-intent`), refusing extensions the
workspace does not desire (`cli/update/refuses-undesired-extensions`), planning
coherent groups and explaining what a refusal prevented
(`cli/update/plans-coherent-groups-and-explains-blockers`), and pure preview
(`cli/update/preview-is-pure`), accepted-content reacquisition
(`cli/update/reinstall-reacquires-accepted-content`), and committed skill
observations (`cli/update/reinstalled-skills-follow-settlement`). The
[specification catalog](../../../specifications/catalog.md) resolves each
identity to its owning project and file.
