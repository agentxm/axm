---
name: refresh
description: Refresh a codebase or specified scope to remain supportable as dependencies, platforms, toolchains, and external contracts evolve.
disable-model-invocation: true
---

Refreshing keeps software viable as the technologies, services,
and environments it depends on evolve.

## Desired outcomes

- **Currency.** Dependencies, platforms, toolchains, and external
  contracts are sufficiently current for the intended uses and
  anticipated support horizon.

- **Supportability.** The resulting configuration has a credible
  path for continued maintenance, security updates, defect correction,
  and future adaptation.

- **Compatibility.** The components of the system work together
  across supported environments, including the constraints imposed
  by transitive dependencies and external consumers.

- **Continuity.** Supported capabilities, data, and consumer
  obligations remain intact throughout the transition. Intentional
  changes to those obligations are explicit and authorized.

- **Sustainable adoption.** The benefits of the resulting
  configuration justify its adoption and ongoing costs, including
  implications for licensing, provenance, ownership, and operation.

- **Coherent migration.** Implementations, configuration, dependency
  declarations, lockfiles, tests, and operating guidance reflect the
  resulting configuration. Transitional machinery has a continuing
  justification or has been retired.

- **Demonstrable compatibility.** Evidence establishes that supported
  uses work under the resulting configuration and that relevant
  transition and recovery scenarios remain viable.

## Appropriate scope

The appropriate degree of currency depends on support commitments,
upstream lifecycles, compatibility requirements, and the consequences
of delaying or undertaking a change.

A supported older version may remain preferable to a newer release.
Retiring an unnecessary dependency may eliminate the need for migration
altogether.

Where a transition must remain open, the remaining consumers,
obligations, ownership, and conditions for completion are clear.

## Expected result

For an opportunity question, the user receives an assessment of
worthwhile updates and migrations, their urgency, dependencies,
and tradeoffs. The subject remains unchanged.

For a change request, the justified updates and migrations are
implemented within the authorized scope. Evidence establishes
the resulting compatibility and supportability, with outstanding
transitions and residual risks made explicit.
