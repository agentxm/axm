---
name: rebuild-tests
description: Explicit user invocation only. Rebuild an existing test suite from the behaviors it protects and keep the replacement only if it earns adoption.
disable-model-invocation: true
---

# Rebuild tests

Run only when the user explicitly invokes `rebuild-tests`. A request to
speed up tests or a discussion of rebuilding them does not start this skill.

`$rebuild-tests [scope]` runs one experiment from baseline through selection.
Use the specified package, module, feature, directory, or suite. With no scope,
use the current repository. Resolve the target against the repository's test
entry points. If a supplied scope is ambiguous, clarify it before editing.
If no existing suite matches, report **Inconclusive** and leave the
repository unchanged.

## Establish the baseline

Find the project's usual test commands and check which cases they discover,
skip, or generate across supported configurations. Run the original suite.
Account for existing failures, retries, and sources of variation before
crediting the replacement with an improvement.

Preserve the original and all local work. Build the replacement in a temporary
copy or worktree with the same production code, including relevant uncommitted
changes. Run the suites separately so neither can pick up the other's tests.
Keep production code, required checks, timeouts, and thresholds unchanged.

## Rebuild from behavior

Trace the old assertions through fixtures, helpers, data rows, mocks, and
snapshots. For each distinct case, identify the conditions, action, observable
result, and failure it would catch. Investigate unusual examples in the
specification or defect history. Preserve unresolved obligations. Flag gaps
where a test would pass even with the behavior broken.

Design a fresh suite from those observations. Choose the least expensive
check that can reveal each failure. Move permutations of a rule into narrow
tests while keeping real interactions that can fail independently. For
example, a pricing calculation can pass while checkout submits the wrong
amount. Keep a check on the submitted amount.

Use the project's test tools and conventions. Improve shared test fixtures
when needed and verify their other callers. For a large scope, rebuild by
area and verify the combined suite before deciding.

## Compare and refine

Match each consequential behavior to a replacement check. Gather evidence
for all five outcomes in proportion to the risk.

- **Effectiveness.** Replay known defects or introduce reversible faults
  in disposable copies. Check that failures identify the intended defect
  and disappear on correct code. If using mutation testing, compare the
  same mutations and investigate each one only the original caught. Higher
  aggregate scores or equal coverage can hide lost protection.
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
withdraw only your changes and reassess. On every exit, remove temporary
worktrees, copies, injected faults, notes, and measurements. Leave no
experiment reports or inventories in the repository.

End with **Improved**, **Unchanged**, or **Inconclusive**. Briefly state
the scope, what changed or prevented adoption, the strongest before-and-after
evidence, and any remaining uncertainty.
