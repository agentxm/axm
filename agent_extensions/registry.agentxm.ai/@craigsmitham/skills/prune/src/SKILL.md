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

- What remains from a retired feature or completed migration?
- Which temporary workarounds have become permanent by default?
- What do we maintain ourselves that something we already use now provides?
- Which choices do we still configure, test, or document when only one behavior is supported?
- If a candidate goes away, what else loses its only reason to exist?

For each candidate, ask what would break if it disappeared and who still
relies on it. Explain which obligations have ended and how the remaining
system meets any that still apply. Weigh the upkeep saved against transition
costs and work shifted elsewhere.

Match the evidence to the consequences of being wrong. Checking how the test
runner discovers fixtures may settle whether a private fixture is expendable.
A public entry point can still have external callers even when a repository
search finds none.

When removal depends on migration, verify that consumers have switched
and the replacement covers their supported uses, including recovery.
If that remains uncertain or incomplete, keep the old path. Identify who
may still need it and what would make removal safe.

When removing an element, clean up anything that existed solely to support
it. Preserve shared resources and tests of retained behavior. Verify that
supported uses still work and the identified upkeep is gone. Report the
evidence and any material uncertainty. A scope with nothing expendable
needs no change.
