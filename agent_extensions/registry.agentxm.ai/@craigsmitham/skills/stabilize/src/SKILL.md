---
name: stabilize
description: Stabilize a codebase or specified scope by correcting failures and material weaknesses in behavior or engineering feedback.
disable-model-invocation: true
---

Restore dependable behavior or trustworthy engineering feedback in the
requested scope. Start with the failure someone experiences, or the evidence
of a material weakness and who would be affected.

For opportunity questions, assess candidates and their tradeoffs. For change
requests, carry the correction through implementation and verification.

Use whichever questions help distinguish the possible causes.

- When does the same operation succeed, and what differs when it fails?
- Where does a green result still need someone to decide whether to trust it?
- What observation would distinguish a correction from another lucky rerun?

Establish the intended behavior. Separate what was observed, the risk the
evidence supports, and what still needs investigation. If containment is
urgent, explain what it restores and which cause or risk remains open.

Choose a bounded correction and exercise the condition that exposed the
weakness. For example, if two jobs collide only when they overlap, run them
together and check the outcome for both. A passing serial retry can restore
progress while providing little evidence about the collision.

Complete any changes needed to keep the feedback reliable. Report the
correction, where it was verified, and what remains uncertain. Claims about
production recovery need observations from production.
