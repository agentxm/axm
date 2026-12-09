---
type: Architecture
status: stable
description: How AXM advances or rematerializes an existing extension resolution.
depends-on:
  - ./overview.md
  - ../workspace/lockfile.md
  - ../workspace/invariants.md
---

# Update

`axm update` changes an already desired extension within an explicitly stated
version intent. Reinstall is an update mode that replaces installed external
content without advancing its accepted resolution.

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
resolution, canonical content, and projections then commit together or roll
back together, while owner pack roots and manifests remain unchanged.

Update and reinstall may replace divergent external canonical extension content
because the command explicitly requests replacement. AXM discloses that
replacement as part of the requested operation.

`--reinstall` reacquires the accepted immutable version, even if a newer
release is available. It preserves durable constraints and Pack member
ownership. It uses the same acquisition, publisher-trust, projection-readiness,
and retained-package settlement path as explicit installation.

Registry reinstallation selects the exact accepted version against current
metadata. Authorization and publisher identity can change independently of
immutable package content, so refreshing them does not authorize different
archive bytes. A Pack reinstall includes its accepted member closure in both
reacquisition and publisher-trust assessment.

Every type-group spelling — `skills update`, `subagents update`, `rules
update`, and the rest — is the root sweep narrowed to one type, and a
positional name selector narrows it further, and `--source` filters only by
source locator. Names never stand in for sources. One planner decides every
spelling, so the same entry settles the same way whichever command names it: a
Registry entry advances within its effective constraint, an ordinary update of
an entry pinned to a Git tag or commit is held unchanged while a newer tag is
reported, an unreachable source blocks that one unit, a release under the
minimum age is held unless an exemption or the one-shot override admits it, a
range never selects a yanked release, and a canonical tree that is missing or
edited is reacquired and reported as updated. Whether an entry is already
current is decided by observing its accepted resolution, its canonical content
and its native output, never by comparing lock rows. Before it plans, a sweep
observes once, together, every enabled pack, skill, subagent, rule, hook and
Knowledge bundle of its requested type whose accepted resolution comes from a
Registry, Git or HTTP source; a sweep of packs observes every one of those
types, because a pack's members are of other types. An entry that resolves to
its accepted resolution and is found current is planned as a settled step that
acquires, exposes and writes nothing, and under the workspace lock the same
observation is repeated for those entries, so a difference refuses the
candidate as stale. A pack is settled whole: when the pack and every member of
its selected graph come from a Registry, none of them is an MCP connection,
they resolve to their accepted resolutions and are found current, no accepted
member would be withdrawn, and the graph its selection proposes carries no
problem the pack transition would refuse for the pack or a member, it is
planned as one settled unit with the pack's label that reports the pack and
each member unchanged, and its step repeats the workspace source authority
check the pack transition makes. Its step names the pack as the extension it
is for, so a sweep of packs reports the pack's own agent outcomes on that unit
and never its members'. A pack with an MCP connection member, from any other
source, or with any member to plan is planned whole through the pack planner.
Selected packs that share a member settle together or are planned together, and
so do a pack and a configured entry that is one of its members: when one of
them is planned, all of them are, in the one closure they would form had none
settled. A pack that shares a member but is not selected, or
whose resolution failed, does not stop the others from settling, as it does
not join their closure when they are planned. While all of them settle, each
reports its own unit, since nothing is written for them. Rules and Knowledge
bundles, standalone or pack members, are not settled while instruction
reconciliation cannot proceed, so their planners report the refusal. Every
other entry is planned through its kind's planner, and its step makes that
decision when it applies.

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

Inline MCP definitions have no accepted external resolution to advance or
reinstall. Workspace-wide update reports each as not applicable, continues with
independent sourced entries, and points to sync for projection reconciliation.
A targeted inline MCP update blocks before source lookup as a source-authority
mismatch.

## Non-responsibilities

Update does not broaden a constraint unless the user supplies one, reinterpret
local drift as workspace authorship, change unrelated resolutions, or bypass
accepted-lock, ownership, stale-plan, locking, and rollback requirements.

Reinstall uses only the exact immutable identity in the authoritative lockfile.
If a mutable source no longer reproduces it and canonical content is missing,
reinstall blocks rather than substituting different bytes. Update may resolve
and atomically accept a new identity within durable intent.

Reinstall is not repair. It does not choose new intent, resolve an unrelated
invariant violation, replace workspace-authored content, or adopt an unowned
path.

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
