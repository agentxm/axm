# Changelog

## 0.7.4

Presents the eleven skills as a workbench for individual or combined use.
The table order doubles as a suggested sequence for routine maintenance.
Pack membership and behavior are unchanged.

## 0.7.3

Combines all eleven skills into one recommended sequence in the README.
Removes the separate maintenance guide and moves its source credits to
the repository’s `THIRD_PARTY_NOTICES.md`. Pack membership and behavior
are unchanged.

## 0.7.2

Shortens the README to the pack’s purpose, recommended maintenance sequence,
and how the skills fit together. Moves source notes to the maintenance
guide. Pack membership and behavior are unchanged.

## 0.7.1

Organizes the README around a routine maintenance cycle. A worked API
client example shows when to change the sequence, skip work, or stop.
Pack membership and invocation behavior are unchanged.

## 0.7.0

Adds `codify` (>=0.1.0) to reduce reliance on contributors remembering
instructions. It looks for unnecessary steps, ways to prevent mistakes
by design, and opportunities to automate required behavior or checks.
It preserves guidance that supports discovery, recovery, and judgment.

The pack now includes eleven explicitly invoked skills and the existing
rule. You can also install `codify` independently.

## 0.6.0

Restores `reconcile` (>=0.2.0) for finding, correcting, and preventing
unintended drift. The skill preserves legitimate differences and makes
unresolved conflicts explicit. When related parts already agree and the
goal is to reduce duplicated upkeep, use `simplify`.

The pack now includes ten explicitly invoked skills and the existing rule.
`reconcile` remains available on its own.

## 0.5.0

Broadens `assess` (>=0.2.0) to judge how well the requested subject serves
its purpose, including strengths worth preserving and limits on the evidence.
Assessment remains read-only.

Updates `align` (>=0.2.0) to distinguish mandatory requirements from
recommendations and examples. Alignment preserves permitted variation
and makes exceptions and remaining discrepancies explicit.

Updates `stabilize` (>=0.2.0) to define dependable behavior, resilience,
and trustworthy feedback. Evidence distinguishes a durable correction
from temporary containment and makes remaining risks explicit.

Updates `refresh` (>=0.2.0) to weigh ongoing support and adoption costs
and preserve compatibility through migration and recovery. Open migrations
identify remaining consumers, ownership, and conditions for completion.

Updates `prune` (>=0.3.0) to define success by the upkeep eliminated and
the capabilities preserved. Removal includes anything that existed solely
to support a retired element.

Updates `simplify` (>=0.3.0) to judge simplicity by what a representative
task takes to understand and complete. The assessment accounts for work
shifted to callers, operators, and maintainers.

Updates `modularize` (>=0.3.0) to judge boundaries by the independence
they provide. Representative changes show which decisions stay local
and which dependencies remain necessary.

Restores `generalize` (>=0.2.0) for extending a capability to related cases
while preserving existing guarantees.

Updates `improve` (>=0.3.0) to compare gains against a representative
baseline, account for costs and tradeoffs, and distinguish demonstrated
benefits from expected ones.

The pack includes nine explicitly invoked skills and the existing rule.
Each skill remains available on its own.

## 0.4.0

Restores `align` (>=0.1.2) for bringing code back into line with applicable
requirements and guidance. The pack now includes eight explicitly invoked
skills and the existing rule. You can still install `align` independently.

## 0.3.0

Adds the standing `minimize-conceptual-complexity` rule to workspace
instructions and requires `simplify` 0.2.0 or later. All seven skills still
require explicit invocation. Install individual skills to use them without
the rule.

## 0.2.1

Clarifies migration after verifying installation and upgrade behavior with
AXM 0.51.0. The seven members and their versions are unchanged. A normal update
selects the new membership but can retain former members' native links as
unmanaged entries. The migration below removes the old pack while AXM still
owns those entries, then installs the new pack.

## 0.2.0

Reorganizes the pack around continuing maintenance: prioritization, dependable
behavior and feedback, support lifecycles, removal, simplification, independent
change, and selected quality improvements.

- Adds `assess`, `stabilize`, `refresh`, and `simplify` at 0.1.0.
- Retains `prune`, `modularize`, and `improve`, requiring their strengthened
  0.2.0 contracts.
- Removes `align`, `reconcile`, `reuse`, and `generalize` from pack membership.
  Those packages remain available independently; their 0.1.1 releases update
  companion documentation, recommendations, and opportunity-question handling
  without changing their purpose.
- Adds conditional sequencing, recurring-maintenance guidance, and examples
  distinguishing opportunity questions from implementation requests.
- Preserves standalone installation and explicit-only invocation for every member.

### Retaining former members

Decide which former members you still use. Before replacing the pack, install
each of those skills directly. For example, to keep `align`, run:

```bash
axm install @craigsmitham/skills/align
```

Use the same command with `reconcile`, `reuse`, or `generalize` for any
others you want to keep. If you need none of them, skip this step. For a
clean migration from 0.1.0, first preview removal:

```bash
axm uninstall @craigsmitham/packs/software-maintenance --preview
```

Compare the proposed removals with your selection. If the preview would
remove a former member you meant to keep independently, declare it directly
and repeat the preview. Preserve any local modifications before proceeding.
When the preview matches your intent,
replace the pack and inspect the result:

```bash
axm uninstall @craigsmitham/packs/software-maintenance
axm install @craigsmitham/packs/software-maintenance
axm list
```

Look for the seven members of the new pack and any companions you selected
directly. Former members that were only supplied by the old pack should be
gone. This sequence was exercised with AXM 0.51.0 and 0.53.1.

If you already used `axm update`, inspect `axm list` for unmanaged former
members. With AXM 0.51.0, successful lint and sync checks do not establish that
those entries were removed. Preserve local changes and confirm ownership before
removing any remaining native entries; do not assume that uninstalling the
updated pack will clean up entries it no longer owns.

## 0.1.0

Initial seven-member pack: `align`, `reconcile`, `modularize`, `generalize`,
`reuse`, `prune`, and `improve`.
