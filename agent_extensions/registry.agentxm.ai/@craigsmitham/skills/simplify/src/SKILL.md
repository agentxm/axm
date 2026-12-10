---
name: simplify
description: Simplify retained software capabilities through more direct implementation, suitable reuse, and appropriate consolidation.
disable-model-invocation: true
---

Make a retained capability easier to understand, change, or operate. Preserve
its supported uses, including differences that matter to callers.

For opportunity questions, explain the candidates and tradeoffs. For change
requests, implement and verify the worthwhile simplification within scope.
Recommend changes only for the burden the user asked to reduce. If a
neighboring defect affects a candidate, state its effect on that candidate.
Leave prioritizing and designing the separate repair to a request for that work.

Trace a supported change through the current implementation. Follow the
questions that fit, along with other opportunities that trace reveals.

- Where does someone have to make the same decision twice? What happens when the answers disagree?
- Which exceptions must a caller understand to use a supposedly simpler interface?
- What could the existing platform do directly, and which guarantees would callers still need?

Check who owns each decision and why it changes. Two calculations that agree
today may implement policies with independent owners. Conversely, when a
supported override needs identical precedence edits in two paths, one
implementation may spare the next maintainer a second edit and a failure mode.

Compare the alternative with keeping the current design. Account for the
migration and any work shifted to callers, operators, or dependency owners.
Verify any platform capability against the version in use.

After a change, exercise the affected callers and trace the same maintenance
task again. Explain which work disappeared and what evidence supports that
claim. Retire supporting machinery as its obligations end. Keep the existing
design when the alternative offers no worthwhile saving.
