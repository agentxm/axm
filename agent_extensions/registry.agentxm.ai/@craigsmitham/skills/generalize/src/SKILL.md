---
name: generalize
description: Generalize a codebase or a specified part to support a broader, coherent family of cases.
disable-model-invocation: true
---

Generalization broadens the applicability of a capability by relaxing
incidental assumptions while preserving the properties that make it useful.

## Desired outcomes

- **Broader applicability.** The capability serves a coherent family of
  cases, including intended uses that were previously awkward or
  impossible to express.

- **Minimal assumptions.** The capability requires only the properties
  of its inputs and environment that its behavior and guarantees depend
  on. Details peculiar to its original use impose no unnecessary
  restrictions on other uses.

- **Meaningful commonality.** The shared concept has a consistent meaning
  across its uses. Its guarantees hold for every supported case.

- **Independent variation.** Decisions that differ between cases can
  vary without disturbing what they share. Specialized behavior remains
  local to the cases that need it.

- **Simplicity of use.** Common cases remain straightforward. Callers
  can express their intent directly, without accommodating the concerns
  of unrelated cases or supplying unnecessary choices.

- **Preserved behavior.** Existing uses retain the behavior and
  guarantees they rely on, including relevant performance characteristics.

## Appropriate scope

The intended uses justify the cost of the generalization. The design
builds on suitable existing capabilities and leaves room for further
uses without committing to speculative requirements.

Keeping cases separate is a valid outcome when their differences
outweigh the value of a shared concept.

## Expected result

For an opportunity question, the user receives an assessment of
worthwhile generalizations, the assumptions they would relax, the
uses they would enable, and their tradeoffs. The code remains unchanged.

For a change request, the generalization is implemented within the
authorized scope. Evidence from existing and newly supported cases
through their normal entry points demonstrates that the shared
guarantees hold and the intended differences are expressible.
