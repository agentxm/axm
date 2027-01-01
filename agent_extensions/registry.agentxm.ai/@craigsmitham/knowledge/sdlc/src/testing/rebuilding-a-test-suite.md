---
type: Guide
title: Rebuilding a test suite
description: Design a fresh suite from protected behaviors and decide whether it should replace the original.
tags: [testing, regression-testing, mutation-testing, test-suite-quality]
status: draft
sources:
  - title: Should you rewrite your whole test suite?
    resource: https://fin.ai/blog/should-you-rewrite-your-whole-test-suite
generated: { by: codex/gpt-6, at: 2026-12-31T18:53:15Z }
---

# Rebuilding a test suite

Would you choose the same tests if you knew which failures mattered and
could start over? [Fin’s experiment](https://fin.ai/blog/should-you-rewrite-your-whole-test-suite)
suggests a way to answer that question. Extract the behaviors first, build a
fresh suite, then compare it with the original. If the goal is simply to
remove redundant checks, see [Pruning a test suite](pruning-a-test-suite.md).

## Establish a fair baseline

Identify which tests the normal local and CI commands actually discover,
including shared fixtures, generated cases, configurations, and skipped
checks. Run the original. Explain existing failures and intermittent results
before interpreting any apparent improvement. A missing test can look like
both a fix and a speedup.

Keep an untouched baseline. Build the candidate in a temporary copy or
worktree that reflects the same production code, including relevant local
changes. Keep each suite out of the other's discovery path. For a large
repository, work by area and repeat the comparison on the assembled suite
to catch shared state, missing cases, and changes in total cost.

## Recover the behavior

For each distinct check, identify the starting conditions, action, observable
outcome, and failure it can expose. Trace assertions through helpers, data
rows, snapshots, and substitutes. Which dependencies must actually participate
for the failure to be observable? Look up unfamiliar edge cases in incident
history, specifications, or the change that introduced them.

Distinguish supported behavior from incidental call order or implementation
details. Record a weak assertion as a gap if it passes with the behavior
broken. Preserve unresolved obligations until the evidence settles them.
Keep these notes temporary. They should let you design the replacement
without copying the original file structure, fixtures, or test count.

## Build from the behaviors

Choose the least costly check that can expose each failure in time to act.
Group examples that exercise the same rule. Keep a real boundary where an
error can arise in transport, storage, assembly, or presentation. Use the
[evidence-matched test world](patterns/evidence-matched-test-world.md) to
decide what a fake can safely replace.

Use the project's existing harness and conventions. When repeated setup,
uncontrolled time, or leaked resources cause problems, fix the common test
fixture where practical. Check its other consumers. Keep production code,
required checks, timeouts, and acceptance thresholds fixed for comparison.
Run each candidate independently of the original suite.

## Challenge both suites

Use evidence proportionate to the risk. For each consequential behavior,
connect the original observation to a replacement check and explain how
it detects the failure. Use the [suite quality criteria](test-suite-quality.md)
for a closer assessment.

| Outcome | Compare |
| --- | --- |
| Effectiveness | Replay known defects or use reversible faults in disposable copies. Confirm that each suite fails for the intended reason and passes on the correct version. |
| Speed | Alternate comparable runs with the same workload, runner, cache state, and parallelism. Compare sample count, median, and spread. Distinguish elapsed time from CPU or runner time. |
| Determinism | Repeat under equivalent conditions, then vary relevant seeds, dates, or time zones. Count first-attempt failures and identify what varies. |
| Isolation | Run cases alone, shuffled, and together. Check for leftover state, resources, and failures that depend on another case. |
| Maintainability | Try a representative rule change or behavior-preserving refactor in a scratch copy. Compare the edits required and how clearly failures identify the broken promise. |

Where mutation testing is available, run the same mutations against both
suites. Investigate each fault the original caught and the candidate misses,
even if the aggregate score rises. Distinguish a missed assertion from a
timeout or a test that never ran. Without mutation tooling, target plausible
faults at the riskiest boundaries. Neither equal coverage nor a passing run
establishes equivalent protection.

For example, suppose the original checkout tests catch a retry that charges
twice. The replacement checks only the success message. Temporarily remove
duplicate suppression and retry the same payment. If the message still
appears, the new check can pass after two charges. Add a check on the number
of recorded charges across the retry, then repeat the challenge.

Now try suppressing every charge after the first, even for a different
order. A single-order test still passes. If the original exercised two
orders against the same store, preserve that distinction by checking for
one charge per order. Remove the faults and verify the correct version again.

## Select one suite

Refine the candidate when a specific change could resolve a missed failure,
a noisy comparison, or unnecessary cost. Repeat the affected measurements.
Stop when the evidence supports a decision or further work is unlikely to
settle it within the available resources.

- **Improved.** The candidate preserves consequential protection, materially
  improves at least one outcome, and shows no material regression in the
  others. Apply only the selected test changes and necessary test support.
- **Unchanged.** A material regression remains or a fair comparison shows
  no worthwhile improvement. Keep the original.
- **Inconclusive.** The evidence cannot settle a consequential question.
  Keep the original and identify what could change the decision.

Check for intervening edits before applying a replacement. Preserve unrelated
work. Remove obsolete test support only after checking its remaining users.
Verify discovery and run the final selection through the usual entry points.
If the applied replacement fails verification, withdraw only your changes
and reassess the outcome. Clean up temporary copies, worktrees, mutations,
and experiment output even if the comparison ends early.
