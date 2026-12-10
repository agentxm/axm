---
name: prune
description: Prune a codebase or a specified part by removing unnecessary elements and their associated maintenance burden.
disable-model-invocation: true
---

Prune within the requested scope so there is less to maintain and operate.
Preserve required behavior and supported uses unless the user has authorized
their retirement.

For opportunity questions, assess candidates and their tradeoffs without
implementing them. For change requests, carry the requested outcome through
implementation and verification within the authorized scope.

Use whichever questions fit the scope to find candidates.

- What remains from a retired feature, completed migration, or expired workaround?
- What do we maintain ourselves that something we already use now provides?
- Which choices do we still configure, test, or document when only one behavior is supported?
- If a candidate goes away, what else loses its only reason to exist?

Follow other opportunities the codebase reveals. For each proposed removal,
explain what still depends on it, how any remaining obligation will be met,
and what upkeep disappears after accounting for transition costs and work
shifted elsewhere.

Match the evidence to the consequences of being wrong. Checking how the test
runner discovers fixtures may settle whether a private fixture is expendable.
A public entry point can still have external callers even when a repository
search finds none.

When removing a candidate, clean up anything that existed solely to support
it. Report what became unnecessary, what supports that judgment, and any
material uncertainty. A scope with nothing expendable needs no change.
