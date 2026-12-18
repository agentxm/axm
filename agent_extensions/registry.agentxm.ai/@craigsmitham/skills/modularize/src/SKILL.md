---
name: modularize
description: Modularize a codebase or a specified part around cohesive responsibilities that can evolve independently.
disable-model-invocation: true
---

Modularization organizes a system into cohesive parts that can
be understood, developed, and changed independently while working
coherently together.

## Desired outcomes

- **Cohesion.** Closely related responsibilities, knowledge, and
  decisions reside together. Each module has a discernible purpose
  that explains what belongs within it.

- **Information hiding.** Implementation details and design decisions
  remain private to the modules that own them. Collaborators need
  only the knowledge necessary to use the capabilities provided.

- **Low coupling.** Dependencies reflect genuine relationships between
  responsibilities. Changes within one module have limited effects
  on unrelated parts of the system.

- **Clear ownership.** Each responsibility and authoritative decision
  has an identifiable home. Independently varying policies retain
  their own ownership.

- **Meaningful interfaces.** Module boundaries expose coherent
  capabilities and explicit guarantees while leaving internal
  implementation choices open.

- **Appropriate dependency direction.** Policy remains independent
  of incidental implementation details. Reusable capabilities remain
  independent of the specialized concerns of their consumers.

- **Coherent composition.** Modules work together through well-defined
  relationships. Integrations own the coordination and translation
  necessary to preserve the meaning of distinct models.

- **Demonstrable independence.** Representative changes remain local
  to the responsibilities they affect. Unrelated modules require
  little or no modification, coordination, or additional knowledge.

## Appropriate scope

Boundaries reflect meaningful differences in responsibility,
knowledge, ownership, and reasons for change.

Better modularity may result from combining related elements,
separating independent concerns, redistributing responsibilities,
or eliminating unnecessary boundaries.

The independence gained justifies the cost of additional interfaces,
integration, migration, and ongoing ownership.

## Expected result

For an opportunity question, the user receives an assessment of
entangled responsibilities, misplaced dependencies, and worthwhile
changes to the system's boundaries. The subject remains unchanged.

For a change request, the justified structural changes are implemented
within the authorized scope. Evidence establishes which changes can
now occur independently, which dependencies remain necessary, and
how supported behavior and consumers have been preserved.
