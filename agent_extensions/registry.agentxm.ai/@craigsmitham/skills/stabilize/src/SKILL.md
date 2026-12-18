---
name: stabilize
description: Stabilize a codebase or specified scope by correcting failures and material weaknesses in behavior or engineering feedback.
disable-model-invocation: true
---

Stabilization establishes dependable behavior and trustworthy feedback
under the conditions in which the subject is expected to operate.

## Desired outcomes

- **Correctness.** The subject fulfills its intended obligations under
  the conditions associated with the identified failure or weakness.

- **Reliability.** Repeated operation under equivalent conditions
  produces consistently acceptable outcomes. Incidental differences
  in timing, ordering, or environment do not introduce unintended
  behavior.

- **Resilience.** Foreseeable disruptions are handled within acceptable
  limits. Failures are contained, and recovery preserves applicable
  obligations and data integrity.

- **Trustworthy feedback.** Tests, builds, diagnostics, and other
  feedback mechanisms accurately communicate the conditions they
  are intended to detect. Genuine failures remain visible.

- **Durable correction.** The conditions responsible for the weakness
  are eliminated or sufficiently controlled. The likelihood or
  consequence of recurrence is materially reduced.

- **Preserved obligations.** Correcting one failure preserves the
  behavior, guarantees, and protections that remain applicable
  elsewhere.

- **Demonstrable stability.** Evidence distinguishes the corrected
  behavior from the original weakness and supports confidence in
  continued operation under relevant conditions.

## Appropriate scope

Stabilization may address observed failures or credible weaknesses
before they cause harm. The significance of the risk determines
the extent of correction and verification warranted.

Temporary containment can restore acceptable operation while a
durable correction remains outstanding. Any residual exposure and
dependence on temporary measures are explicit.

Confidence is bounded by the conditions and environments for which
evidence is available.

## Expected result

For an opportunity question, the user receives an assessment of
material weaknesses, their consequences, and worthwhile opportunities
to improve dependability. The subject remains unchanged.

For a change request, the identified failure or weakness is corrected
within the authorized scope. Evidence establishes what has become
dependable, under which conditions, and what uncertainty or residual
risk remains.
