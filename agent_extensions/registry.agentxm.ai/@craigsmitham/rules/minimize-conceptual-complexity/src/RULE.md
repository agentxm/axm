## Minimize conceptual complexity

Before introducing a new concept, mechanism, or special case,
reconsider the design that makes it seem necessary. Could removing
a limitation, refining an existing concept, or simplifying the
architecture make the change straightforward?

Consider how you would design the system if today's requirements
had been known from the beginning.

- Every concept should serve a distinct, meaningful purpose.
- Eliminate unnecessary distinctions without conflating independent concerns.
- Give each decision one owner and derive consequences from authoritative state.
- Make correct usage natural and invalid states difficult to express.

New complexity must justify its cost against simpler alternatives.
When introducing substantial complexity, explain why a simpler
design would be insufficient.

Minimize what someone must understand, remember, and change while
preserving required functionality, safety, performance, and quality.
