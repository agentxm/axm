# Effect

Adopt Effect v4 incrementally in TypeScript applications and scripts. This
pack installs the [Use Effect rule](https://github.com/craigsmitham/agent-extensions/tree/main/rules/use-effect)
and [38 design and review checklists](https://github.com/craigsmitham/agent-extensions/blob/main/knowledge/effect/src/index.md).

```sh
axm install @craigsmitham/packs/effect
```

The rule applies across the workspace’s TypeScript code by default. Select
the agents that should receive it and enable instruction syncing during
setup. To consult the checklists without activating that policy, install
`@craigsmitham/knowledge/effect` on its own.

## Try a change

Ask the agent to add a bounded retry to a TypeScript job that calls a service.
Expect an incremental change to the relevant code, preserving the job’s output
and leaving unrelated code alone. Use the iteration checklist to check which
failures are safe to retry and whether the attempt count includes the first call.

```sh
axm knowledge concepts get '@craigsmitham/knowledge/effect#iteration'
```

For a job that also writes to a queue, check
[Persisted queues](https://github.com/craigsmitham/agent-extensions/blob/main/knowledge/effect/src/persisted-queues.md)
for duplicate delivery after a worker restarts.

## Compatibility

The checklists target `>=4.2.1 <5.0.0` and were reviewed against
[Effect 4.2.1](https://github.com/Effect-TS/effect/tree/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b).
Check the installed minor version for unstable APIs and the patch version for
experimental ones. The rule alone applies from Effect 4.0.0.

Extension major versions track the Effect major. Minor and patch numbers
advance independently. Pack 4.3.0 requires knowledge `>=4.3.0 <5.0.0` and
rule `>=4.0.0 <5.0.0`. The [update log](https://github.com/craigsmitham/agent-extensions/blob/main/knowledge/effect/src/log.md)
records the evidence and limits of each review.

The pack and knowledge manifests recommend npm packages. AXM leaves npm
installation to the project. Choose only the adapters and tools you need
and [match their versions to core](https://github.com/Effect-TS/effect/blob/effect%404.2.1/MIGRATION.md#versioning).
RPC, workflows and persistence ship in `effect` itself. Use a platform
package for the host, a SQL driver for its database, a language model
provider for Effect AI or an atom binding for the chosen UI framework.
The [manifest](pack.json) lists the recommendations, including the
experimental [Cloudflare integration](https://github.com/Effect-TS/effect/tree/effect%404.2.1/packages/platform/cloudflare).

## Migrating from the previous names

| Previous identity | Replacement |
| --- | --- |
| `@craigsmitham/packs/effect-v4` | `@craigsmitham/packs/effect` |
| `@craigsmitham/knowledge/effect-v4` | `@craigsmitham/knowledge/effect` |
| `@craigsmitham/rules/use-effect-v4` | `@craigsmitham/rules/use-effect` |

In the project where you installed the Registry pack, run
`axm migrate @craigsmitham/packs/effect-v4 --preview`. If you installed the
knowledge bundle or rule independently, use its previous identity from the
table. Check that the preview names the replacement you intend. AXM does
not copy source-specific configuration, so review any settings you need to
carry over before proceeding.

Run the previewed command without `--preview`, then run `axm list`. For a
pack migration, look for the new pack together with its knowledge bundle and
rule. For a standalone migration, look for the replacement of that component.
Check that the old identity has disappeared and that the replacement has
the intended settings. The replacements continue to target Effect 4.x.

The former `@craigsmitham/skills/craft-effect-v4` routing skill is no longer
part of the pack. Open topics directly with `axm knowledge concepts`.
