---
type: Guide
title: Naming scheduled jobs
description: Choose or review a recurring job name by checking its action, scope, cadence, and the callers that depend on it.
tags: [software-operations, scheduling, cron, automation, naming]
status: stable
sources:
  - id: hangfire
    title: Performing recurrent tasks
    resource: https://docs.hangfire.io/en/latest/background-methods/performing-recurrent-tasks.html
  - id: kubernetes
    title: CronJob
    resource: https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/
generated: { by: codex/gpt-6, at: 2026-12-08T16:52:49Z }
---

# Naming scheduled jobs

Give the person scanning a scheduler enough information to decide what running or pausing a job would do. Start with a verb and its object. Three jobs can examine the same packages and deserve different names: **Report available updates**, **Propose dependency updates**, and **Apply dependency updates**.

## Review the name against the job

When creating or renaming a job, open its registration and follow its handler through the actions it can take. Compare the proposed name with that evidence.

| Question | What to look for |
| --- | --- |
| What can a run do? | If the handler can land an update, use a verb such as **Apply**. If it stops after opening a proposal, use **Propose**. |
| Would an operator pause one action while keeping another active? | A job called **Verify main CI** that can also land repairs hides a separate decision. Give verification and repair independent controls. Diagnosis, retry, and checking a fix can stay together under **Resolve CI incidents**. |
| Can the operator identify the target in the job list? | Add a stable qualifier such as **Apply dependency updates · owner/repo** when sibling jobs would otherwise look identical. |
| Would the name survive a schedule change? | **Prepare weekly dependency digest** still describes a seven-day report when delivery moves to Tuesday. Keep the hour and weekday in the scheduler when they describe only the trigger. Kubernetes, for example, stores the name and schedule separately.[^kubernetes] |

## Verify a rename

Look up the job through the same routes its callers use, including webhook registrations and reports. Prefer a stable job ID where available. Some schedulers use the supplied identifier to create or update a registration, so changing it can create a second recurring job.[^hangfire] After a rename, confirm that the scheduler lists one intended registration and that each caller resolves it. If a report shows a missing run, check its lookup against the renamed job and recheck the report against a known run.

[^hangfire]: [Hangfire, Performing recurrent tasks](https://docs.hangfire.io/en/latest/background-methods/performing-recurrent-tasks.html)
[^kubernetes]: [Kubernetes, CronJob](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/)
