---
type: Guide
title: Reporting scheduled job outcomes
description: When a recurring job finishes, show what the run established and notify the person who can act on a change.
tags: [software-operations, scheduling, cron, reporting, notifications]
status: draft
---

# Reporting scheduled job outcomes

Someone scanning run history needs to know what happened to the work. Put the outcome, its scope, and any next action on the first visible line. Keep the execution ID and diagnostic details available underneath. Link to the run, revision, proposal, or report that supports the result.

| Outcome | Example first line |
| --- | --- |
| ⚪ No action | No eligible updates in the catalog repository. |
| 🔵 In progress | Started CI for revision abc123. Awaiting the hosted result. |
| 🟢 Verified | Repair abc123 passed hosted CI. Incident closed. |
| 🟠 Needs decision | Approve recovery of the saved receipt for revision abc123? |
| ⏸️ Blocked | Waiting for the deployment owner to recover the dev receipt for abc123. |
| 🔴 Job failed | Could not read GitHub run history. The CI result is unknown. |

Pair the icon with text. Use a more specific verb when the job produced something: **Opened pruning PR #42** tells a reviewer where to go. Reserve **Verified** for the result the check actually observed. A successful dispatch establishes that CI started.

## Investigate before asking for help

Read the evidence that can change the next action. For a failed check, inspect the failing step and the revision it exercised. For a partial rollout, compare the last successful receipt with the intended target before recommending a retry. If the job owns the next step, perform it and verify the result. If the cause remains uncertain, recommend the specific observation that would distinguish the likely causes.

Before sending an exception report, check what the reader can find:

- **Finding and evidence.** What happened to which item? Where can the reader inspect the run, check or receipt? Identify anything the job could not observe.
- **Recommendation.** What should the agent do next and why? Name the action, its owner and any prerequisite.
- **Decision or next check.** For **Needs decision**, ask the exact question that unlocks the action. For **Blocked**, identify what will clear the dependency and when the job checks again. Honor a decision already made.
- **Recovery.** Link the passing evidence to the original item. A worker that can read the service again has restored observation. Confirm the product outcome separately.

For example, a release job might report **⏸️ Blocked · Production is waiting for a dev smoke receipt for abc123.** The deploy run shows that dev completed but receipt publication failed. The deployment owner can recover the saved receipt and verify its target. The release job checks it at the next window. The operator has no decision to make while that recovery is pending.

## Decide who needs a message

Record each run in local history. Send an actionable change to the owner, with scope, evidence, and the decision or next step. A newly blocked repair warrants a message. A later check against the same failure can say **Still blocked** in history. Keep the recommendation and evidence in the notification as well as in history. Identify a repeated condition by job, affected item, blocker and recommended action. A wording change or poll time alone does not warrant another alert. Send a changed decision when new evidence changes the recommendation. Send one recovery message when the fix passes verification. A scheduled digest can deliver its report on each run because receiving the report is its purpose.

## Check the result as an operator

- Read the collapsed history row. Can you tell what happened before opening the run?
- Exercise the same blocked case twice. Look for two local results and one alert for the blocker.
- Verify the repair and check that the recovery refers to the same incident and the passing revision.
- Fail the worker before it can read CI. Its result should identify the failed observation and leave the CI verdict unknown.

Use [Naming scheduled jobs](naming-scheduled-jobs.md) when the job title itself makes its effect unclear.
