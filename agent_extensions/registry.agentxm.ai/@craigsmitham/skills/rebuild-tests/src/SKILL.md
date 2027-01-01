---
name: rebuild-tests
description: Explicit user invocation only. Audit every case in scope, remove the tests in an isolated copy, rebuild from behavior and verify the result before deciding whether to adopt it.
disable-model-invocation: true
---

# Rebuild tests

Run only when the user explicitly invokes `rebuild-tests`. A request to
speed up tests or a discussion of rebuilding them does not start this skill.

`$rebuild-tests [scope]` runs one experiment from baseline through selection.
Use the specified package, module, feature, directory, or suite. With no scope,
use the current repository. Resolve the target against the repository's test
entry points. If a supplied scope is ambiguous, clarify it before editing.
If no existing suite matches, report **No matching suite** and leave the
repository unchanged.

## What counts as a rebuild

Reconstruct every area in scope from an audited description of the behaviors
it protects. Split large scopes into batches and finish them all, even when
early results show a material gain. Keep the original suite intact until
selection. This also applies to a persistent goal such as
`/goal $rebuild-tests this repo`.

Track progress separately from the adoption decision. While work remains,
continue with the next unfinished area. If interrupted or genuinely blocked,
save the evidence and report **Incomplete**, the outstanding IDs, the blocker
and the next action. Finish independent work first. If working toward a goal,
leave it open while required work remains.

## Keep evidence across sessions

Use a durable, private directory outside the product tree. Give the user
its location. Keep secrets and sensitive data out of the records. Save
machine-readable inventories, mappings and runner results as you go.
Link each stage to the exact inputs and preceding revision. Prefer
independent runner records where available. Identify self-reported steps.
A replayable patch alone cannot establish when it was made.

Checkpoint each stage with its evidence paths, unfinished IDs and next
action. On resume, verify the revision, local changes, configurations and
records. Repeat steps with missing or stale evidence. An earlier summary
alone cannot close a step.

## Establish the full scope

Preserve local work. Make an isolated baseline and candidate with the same
production code, including relevant uncommitted changes. Record the revision,
local patch identity, tool versions, settings and normal verification commands.
Keep production code, mandatory instructions, discovery rules, required
checks, timeouts and thresholds fixed. Keep the suites out of each other's
discovery paths. Define the required execution matrix, plausible faults,
performance measures and material regressions before comparing results.
Derive them from the requested scope, project requirements and risks.
Record later additions and why they matter.

Reconcile source declarations, actual runner discovery and local and CI entry
points. Include unconventional suites, imported and generated tests, data
rows, snapshots, type checks, platform variants, skips and disabled cases.
For unbounded generators record the property, domain, constraints, seeds
and known counterexamples. Distinguish discovery from execution.

Give each original case a stable ID using its runner, configuration, source,
declaration and row identity. Disambiguate duplicate titles. Assign every ID
to an area. Run the original suite. Save the inventory and baseline reports
before rebuilding. Record failures, retries, skips and unavailable runs.
Investigate discrepancies. Keep the original inventory, explain corrections
and recheck affected areas. A missing platform leaves work open. It cannot
remove cases from scope.

## Rebuild each area in order

1. **Audit.** Trace every case through its assertions, helpers, fixtures,
   mocks, snapshots and generated inputs. Record the starting conditions,
   action, required boundary, observable result and specific failure each
   assertion can distinguish. Cite the source and relevant specification or
   defect history. Separate intended behavior from what the current check
   actually detects. Record weak checks and unresolved expectations.
   A case may protect several behaviors. Group identical rules only when
   each input and expected result remains traceable. Save this mapping
   before teardown. Add the specific challenges suggested by this audit
   before observing candidate results.
2. **Remove.** In the candidate alone, remove every original test for this
   area, including inline checks, test generators and test-owned snapshots.
   For inline tests, remove only the test code. Record any shared infrastructure
   that must remain and verify it cannot supply the old cases. Preserve required
   project guidance and contracts. Set aside optional examples that prescribe
   the old design. Inspect the stripped tree and rerun the same discovery
   commands. Save the results and a reproducible intermediate tree or patch
   against the area's starting revision before writing replacements. Require zero
   in-area tests with other areas accounted for. A broken collector,
   changed filter, skipped suite or missing dependency cannot establish zero.
   Where a runner cannot enumerate cases, demonstrate absence by inspecting
   the actual build inputs and source. Resolve uncertainty before writing.
3. **Reconstruct.** Start from that verified state. Use the behavior record,
   accepted contracts and production interfaces to design the cheapest
   checks capable of exposing each failure. Preserve real interactions where
   they matter. Do not restore, copy, rename or mechanically transform the
   original tests. Where a separate authorized build context is available,
   supply the audited behaviors, constraints and stripped candidate there.
   Withhold the original test bodies until comparison. Reuse required paths
   and exact contract values as needed. Review similar test bodies against
   the record. Check other users of any changed shared support. Run the
   replacements. Save the results and the replacement tree or patch relative
   to the verified empty state.
4. **Reconcile.** Link each behavior to specific replacement assertions and
   actual runner IDs. Trace every candidate check back to an original
   obligation or an explicitly identified new gap. Justify any retired
   expectation with evidence that it no longer applies. Duplicates still
   map to their shared replacement. Never close a case on a matching name,
   green run, file count or an assertion that it was already good.
5. **Challenge.** For each consequential failure mode record a discriminating
   challenge and its expected observation. Replay known regressions and use
   reversible faults in disposable copies. One challenge may cover multiple
   rows if it exercises their relevant distinctions. Explain any alternative
   evidence where fault injection is infeasible. Compare the same faults
   against both suites. Record the failing assertion and verify recovery on
   correct code. Distinguish intended detections from timeouts and unrelated
   failures. Investigate every original-only detection and shared survivor.
   Preserve adverse results even when the aggregate improves.

For example, a retry test may check both the receipt and the number of
charges. If the replacement asserts only the receipt, a double charge could
pass. Replay a duplicate charge, then check that a second, distinct order
can still be charged. Preserve each distinction in the mapping.

After each area report completed and total areas, cases audited against
the full inventory, behaviors reconstructed against those identified,
challenges run against those planned and open exceptions. Continue with
the first unmet requirement.

## Compare the assembled suites

Repeat normal discovery and execution across the full requested scope.
Check shared setup, cross-area interactions and all required configurations.
Record baseline failures separately.

- **Effectiveness.** Compare detections by failure mode across the combined
  suite. Recheck shared boundaries and original-only detections after fixes.
- **Speed.** Alternate runs under comparable workload, cache, runner, and
  parallelism conditions. Compare the median and spread over multiple runs.
  Distinguish feedback time from compute usage.
- **Determinism.** Repeat runs, count failures before retries, and vary
  relevant inputs such as seeds, time zones, or dates.
- **Isolation.** Run cases alone, together, and in different orders. Look
  for leaked resources, shared state, and dependence on earlier tests.
- **Maintainability.** Compare how clearly failures explain the broken rule
  and how many expectations a representative change would require editing.

Repair specific weaknesses and repeat the affected comparisons while more
work is likely to change the decision. Check that apparent savings survive
normal test discovery and execution across the requested scope.

## Verify completion before selection

Use the project's tools or write a checker in the evidence directory.
Recompute the following from the saved trees, inventories and runner results
independently of the progress summary. Compare sets of IDs in both directions.
Reject duplicate IDs, dangling links and unexplained differences even when
totals match. Save the check, command, inputs, output and exceptions.

- All original IDs are audited. Every area has a verified removal state
  preceding reconstruction. No original test bypassed reconstruction.
- Every original observation has a traceable disposition. Every applicable
  behavior has an executed replacement or a demonstrated failure of the candidate
  to protect it. An omitted area or unattempted replacement is unfinished.
  Every candidate check has a purpose. Links resolve to the tested revisions.
- All required comparisons and verification runs have attributable results.
  A failed check is evidence. A required check that never ran is unfinished.

Test the checker on three disposable copies of the records. Delete one
original row from the first audit, remove a teardown record from the
second copy and omit a replacement's execution result from the third.
Require each rejection to identify the specific omission. Rerun on the
intact evidence.

Separately review the mappings against the actual assertions. Challenge
ambiguous substitutions, consolidated cases, weaker test environments
and proposed retirements. Record any demonstrated loss separately from
missing evidence.

If any required work is missing, continue or report **Incomplete** if blocked.
A documented failure of a fully evaluated candidate can support **Unchanged**.
Never adopt with a missing obligation, unresolved consequential risk, unexplained
original-only detection or material regression in any area.

## Select one suite

- **Improved.** Adopt the replacement only if it preserves consequential
  fault detection, materially improves at least one outcome, and causes no
  material regression in the others.
- **Unchanged.** Keep the original if a regression remains or a fair
  comparison finds no meaningful benefit.
- **Inconclusive.** Keep the original if the evidence cannot settle a
  material question. Explain what remains unknown.

Check for intervening edits before applying a replacement. Leave only the
selected tests and necessary test support ready for review. Run the normal
checks on the final selection. If the replacement fails verification,
withdraw only your changes and reassess.

On every exit, save the private evidence needed to resume or replay the
decision. Keep the audited mapping, intermediate patches, candidate diff,
challenge definitions, results and verification commands outside the product
tree. Remove disposable environments, injected faults and scratch files.

Report completion separately from selection. Give the scope, reconciled
counts, exceptions, strongest gains and losses by area, aggregate comparison,
evidence location and replay command. State which suite remains. Reserve
**Improved**, **Unchanged** and **Inconclusive** for completed experiments.
