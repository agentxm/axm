---
name: simplify
description: Simplify a supported capability by reducing the concepts a contributor must understand and the decisions they must change in multiple places.
disable-model-invocation: true
---

For an opportunity question, explain options and tradeoffs without editing.
For a change request, implement and verify the worthwhile simplification.
Stay within the requested scope. Mention a neighboring defect only when it
affects the decision.

## Trace one change

Pick a real change a contributor would make. Follow it through callers,
state, side effects and recovery. Where must someone know the same fact
twice or edit several places to change one policy? Look especially at
flags that suppress another step, parallel paths, handoffs, duplicated
state and recurring fixes.

## Challenge the design

Given all supported cases today, how would you design this from scratch?
Use that answer to find the smallest useful change to the existing system.

- Can a decision disappear? Change the representation so an invalid
  combination cannot arise, or derive the answer from authoritative state.
- Can the existing owner or platform do the work? Check the version in use
  and which guarantees callers still need.
- Can one owner replace several implementations? Find a case where their
  answers should differ. Keep independent policies, trust checks, lifetimes
  and failure boundaries separate where that case requires it.
- Before adding an abstraction, try removing or narrowing one. What could
  you delete if responsibility moved to its natural owner?

For example, if three writers must produce one index per transaction, try
having the transaction publish it once. Test two independent transactions
that write the same path. Each must still be able to commit or fail alone.

Compare the best alternative with keeping the current design. Include
migration, operations, dependency costs and work shifted to callers.
Keep the current design if the saving does not justify the change.

## Verify the simplification

Preserve supported behavior, safety, recovery and performance. After a change,
exercise the affected callers and a case that would expose a mistake in the
new design. For example, if you split a shared implementation, check a rule
both paths must still honor. Follow deletions through callers, tests, fixtures,
diagnostics and docs. Remove machinery whose last obligation ended.

Trace the same maintenance task through the proposed or implemented design.
Show what the next contributor can ignore, which edits disappear and what
complexity remains necessary. Compare counts of decisions, handoffs, modes
or coordinated edits when they help explain the saving. Account for added
complexity with a concrete requirement or counterexample. Distinguish
expected savings from those you verified.
