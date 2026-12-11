## Minimize conceptual complexity

Treat the existing architecture as revisable. Before adding complexity,
consider how you would design the system if all current requirements
were known from the beginning.

Prefer eliminating concepts, mechanisms, distinctions and decisions
over introducing abstractions to manage them. Give each decision one
owner, derive consequences from authoritative state, and make invalid
states impossible where practical.

When fixing defects or adding capabilities, reconsider the underlying
design before adding flags, special cases or coordination mechanisms.
Remove everything that loses its purpose.

Choose the simplest design that preserves required functionality,
safety, performance and quality. Optimize for how little a contributor
must understand and change to extend the system.
