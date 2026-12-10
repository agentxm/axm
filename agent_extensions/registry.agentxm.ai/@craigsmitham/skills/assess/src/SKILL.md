---
name: assess
description: Assess maintenance health and prioritize worthwhile interventions in a codebase or specified scope; assessment only.
disable-model-invocation: true
---

Start with the maintenance decision the user needs to make and the scope they
can act on. For example, choosing what to fix before the next release calls
for evidence about that release and the people who depend on it.

Use whichever questions help with that decision.

- Where do people repeatedly intervene to keep a supported workflow running?
- Which upcoming change, support deadline, or failure would make waiting costly?
- What observation would change which intervention you recommend first?

For a broad health assessment, look across behavior and data integrity,
security, verification and delivery, compatibility, structure, operational
work, and the instructions people rely on. For a bounded request, follow
the relevant evidence. A failure history can establish recurrence. A complex
module may warrant a closer look if a planned change will touch it.

Rank the worthwhile interventions. For each, point to the evidence, who bears
the cost of leaving things as they are, and what the response would cost or
risk. State which obligation it must preserve. Explain why the first choice
deserves attention now and what it depends on.

Identify material gaps in coverage and promising leads that still need
evidence. If the evidence favors keeping the current arrangement, say why.
Keep the assessment read-only, including the work tracker.
