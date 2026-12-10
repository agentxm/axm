---
name: modularize
description: Modularize a codebase or a specified part around cohesive responsibilities that can evolve independently.
disable-model-invocation: true
---

Find a representative change that spreads across responsibilities in the
requested scope. What decision set it in motion? Who else had to change
code, coordinate a release, or understand a detail that belonged elsewhere?

For opportunity questions, recommend boundaries and explain their costs.
For change requests, implement and verify the change within scope.

Use questions like these where they fit.

- Which decisions tend to change together, even though they live in different places?
- Which decisions have different owners or reasons to change, even though they share a module?
- Trace a change from the other side of a proposed boundary. What would still have to cross it?

For example, trace both a pricing-rule change and a delivery-format change.
Pricing can own the meaning of a quote while a delivery adapter owns its
wire representation. If each still needs to know the other's rules, moving
the files has left the original coordination cost in place.

Keep related decisions together and expose what collaborators need. Let the
integration own translation between models. Weigh the independence gained
against the cost of another interface, its migration, and its ongoing owner.

Exercise the affected behavior and walk the representative changes through
the result. Show where edits would now land and which dependencies remain.
Preserve supported consumers through the transition and identify any still
using the old boundary. Retain the existing structure when it serves those
changes well.
