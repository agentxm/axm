---
name: spot-sprawl
description: >-
  Find avoidable work in maintaining code, configuration, infrastructure, and
  delivery tooling. Recommend the changes that would save the most upkeep
  while preserving what people rely on.
---

# Spot Sprawl

Assess the requested scope. Leave the code and work tracker untouched.

Start with whichever questions fit, and follow other opportunities the evidence reveals.

- What do maintainers repeatedly change, coordinate, or troubleshoot that could go away?
- Where are we maintaining a custom solution to a problem our tools already solve?
- Where does one policy change require several edits? Do those implementations need to evolve together?
- Who would take on the work we propose to remove?

Compare plausible remedies with keeping the current arrangement. Check tool
capabilities against authoritative information for the relevant version and
include any upgrade or adoption cost. Before recommending consolidation,
establish that the implementations express the same rule and can change together.

Rank supported findings by the upkeep they would save after migration and
ongoing costs. For each, point to the evidence, explain what people still rely
on, and show how the change preserves it. Flag promising leads that need more
evidence. If no change offers a worthwhile saving, say so.
