---
name: simplify
description: Simplify a codebase or specified scope by reducing the complexity required to understand, use, and change its supported capabilities.
disable-model-invocation: true
---

Simplification reduces the knowledge, reasoning, and coordination
required to work with a system while preserving its intended
capabilities and qualities.

## Desired outcomes

- **Conceptual economy.** The system requires fewer concepts,
  distinctions, mechanisms, and exceptions to explain how it works.
  Each remaining concept serves a meaningful purpose.

- **Directness.** The relationship between intent and implementation
  is readily understandable. Behavior can be followed without
  unnecessary indirection, translation, or coordination.

- **Clear ownership.** Each decision has an identifiable owner.
  Consequences follow from authoritative information wherever
  practical, reducing the need to synchronize independent
  representations of the same fact.

- **Fewer possible mistakes.** The design makes invalid states,
  contradictory decisions, and incorrect usage difficult or
  impossible to express.

- **Economy of change.** A meaningful change requires less knowledge
  of unrelated concerns, fewer coordinated edits, and fewer places
  where the same decision must be reconsidered.

- **Preserved distinctions.** Independently varying policies,
  responsibilities, lifetimes, and failure boundaries remain
  distinguishable wherever their differences matter.

- **Preserved capabilities.** Supported behavior, safety, reliability,
  recovery, performance, and other applicable obligations remain
  intact.

- **Demonstrable simplicity.** A representative use or maintenance
  task reveals what someone can now accomplish with less knowledge,
  reasoning, or effort.

## Appropriate scope

Simplicity is judged in the context of the whole affected system.
The benefits account for complexity transferred to callers,
dependencies, operators, and future maintainers.

A simpler design may contain more code, retain deliberate duplication,
or introduce an abstraction that eliminates several other concepts.

The existing architecture is open to reconsideration. Complexity
that follows from genuine requirements remains justified. The cost
of changing the design should be proportionate to the benefit.

## Expected result

For an opportunity question, the user receives an assessment of
avoidable complexity, what gives rise to it, and worthwhile ways
to eliminate it. The subject remains unchanged.

For a change request, the justified simplification is implemented
within the authorized scope. Evidence establishes which complexity
has disappeared, which remains necessary, and how supported
capabilities have been preserved.
