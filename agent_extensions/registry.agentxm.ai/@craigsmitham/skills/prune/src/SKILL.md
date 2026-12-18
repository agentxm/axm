---
name: prune
description: Prune a codebase or a specified part by removing unnecessary elements and their associated maintenance burden.
disable-model-invocation: true
---

Pruning reduces what must be understood, maintained, supported,
and operated by removing elements that no longer justify their
continued presence.

## Desired outcomes

- **Purposeful retention.** The remaining elements serve a current
  purpose, fulfill an applicable obligation, or provide value that
  justifies their continued presence.

- **Reduced burden.** Removal meaningfully reduces the work, cost,
  complexity, or risk associated with maintaining and operating
  the system.

- **Complete removal.** Dependencies, configuration, abstractions,
  tests, documentation, and operational machinery that existed
  solely to support a removed element are retired with it.

- **Preserved capabilities.** Supported uses, required behavior,
  data, and recovery capabilities remain intact unless their
  retirement has been explicitly authorized.

- **Coherent remainder.** The remaining system is internally
  consistent and understandable on its own. Shared resources
  and protections for retained behavior remain available.

- **Resolved dependencies.** Consumers of removed elements have
  migrated, been retired, or otherwise ceased to depend on them.

- **Demonstrable benefit.** Evidence establishes that the identified
  burden has been eliminated and that remaining obligations
  continue to be fulfilled.

## Appropriate scope

The value of removal accounts for transition costs, continuing
obligations, and any burden transferred elsewhere.

The confidence required to establish that an element is expendable
reflects the consequences of its removal. Absence of observed use
alone may be insufficient, particularly for public interfaces,
infrequent operations, and recovery mechanisms.

Where removal depends on an incomplete migration or unresolved
obligation, the dependency and conditions for safe removal are clear.

A scope in which everything justifies its continued presence
requires no change.

## Expected result

For an opportunity question, the user receives an assessment of
what could be removed, why it is expendable, what burden its removal
would eliminate, and what conditions affect that decision. The
subject remains unchanged.

For a change request, justified removals are complete within the
authorized scope. Evidence establishes what has been eliminated,
which capabilities remain intact, and any remaining uncertainty.
