# Effect v4 checklists

Use these 38 checklists to design, implement, maintain or review TypeScript
with Effect 4.2.1 or later in the 4.x line. Installing this bundle alone
leaves the workspace’s TypeScript adoption policy unchanged.

```sh
axm install @craigsmitham/knowledge/effect
```

For discovery through an agent’s instructions, select the agent and enable
instruction syncing during project setup. For command-line lookup alone,
you can leave the agent selection empty.

## Try a review

A connection sometimes stays open after a request is interrupted. Find who
owns the connection and check whether its finalizer runs on interruption.

```sh
axm knowledge concepts get '@craigsmitham/knowledge/effect#resource-safety'
```

If a background job runs twice, search by the symptom.

```sh
axm knowledge concepts query redelivery
```

Start with [Persisted queues](src/persisted-queues.md) for the gap between a
write and its acknowledgement. Use [Durable workflows](src/durable-workflows.md)
when the write runs again as a suspended activity resumes.

Browse the [index](src/index.md) for the other topics and the
[review history](src/log.md) for the exact versions and source revisions.
The [Effect pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/effect)
adds the workspace rule for incremental Effect adoption across TypeScript.
