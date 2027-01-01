---
type: Guide
title: Reporting scheduled job outcomes
description: When a recurring job finishes, show what the run established and notify the person who can act on a change.
tags: [software-operations, scheduling, cron, reporting, notifications]
status: stable
generated: { by: codex/gpt-6, at: 2026-12-11T03:42:39Z }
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
- **Recommendation.** What should happen next and why? Name the action, its owner and any prerequisite.
- **Decision or next check.** For **Needs decision**, ask the exact question that unlocks the action. For **Blocked**, identify what will clear the dependency and when the job checks again. Honor a decision already made.
- **Recovery.** Link the passing evidence to the original item. A worker that can read the service again has restored observation. Confirm the product outcome separately.

For example, a release job might report **⏸️ Blocked · Production is waiting for a dev smoke receipt for abc123.** The deploy run shows that dev completed but receipt publication failed. The deployment owner can recover the saved receipt and verify its target. The release job checks it at the next window. The operator has no decision to make while that recovery is pending.

## Make work visible

Record every invocation in scheduler history. An empty discovery poll ends there. When discovery finds work, create or reuse its card on the shared work board before starting investigation or execution. If the scheduled run itself produces a deliverable, open the card at the start. A weekly review with no findings still has a result. Link the scheduler entry to each card it observed or advanced.

Use one shared board and one unfinished card per job and repository. Keep revision, version and run IDs as evidence. Serialize admission and worker claims so overlapping triggers and restarts converge. Keep the latest finding, next action and wake condition at the top of the card. Resume automatically when the dependency clears or the window opens. Close with verified evidence, or link superseded work to the successor responsible for delivery.

## Decide who needs a message

Perform approved recovery and bounded retries automatically. Notify the operator when a decision or access change is required, or the job exhausts its recovery window. Include the impact, investigation, attempted recovery, recommendation and card link. Identify the blocker by its cause and affected card so repeated polls stay quiet. Send one recovery update when an announced blocker clears. Record ordinary progress, deliverables and successful completion on the card.

## Keep completed work accessible

Set a retention period for the board. Before archiving, recheck the current status and age since the latest completion. Keep superseded cards visible until linked to their successor. Record the archived IDs in scheduler history and preserve access to their evidence.

## Check the result as an operator

- Replay an empty poll and start a scheduled review. Can you see the review in progress and both runs in history?
- Trigger the same job twice concurrently and restart it. Does one worker own one unfinished card?
- Let an automatic retry succeed. Does the card show the result without paging anyone?
- Observe the same persistent blocker twice, then clear it. Did the operator receive one actionable alert and one recovery?
- Preview an archive sweep. Verify that a reopened card stays visible, an archived card retains its evidence, and an immediate repeat archives nothing further.

Use [Naming scheduled jobs](naming-scheduled-jobs.md) when the job title itself makes its effect unclear.
