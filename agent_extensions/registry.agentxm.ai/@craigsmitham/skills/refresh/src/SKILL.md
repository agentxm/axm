---
name: refresh
description: Refresh a codebase or specified scope to remain supportable as dependencies, platforms, toolchains, and external contracts evolve.
disable-model-invocation: true
---

Keep the requested scope supportable as its environment changes. Identify
what is changing upstream and which supported use depends on it.

For opportunity questions, explain which migrations are worthwhile and why.
For change requests, implement and verify the justified migration within scope.

Use whichever questions bring the compatibility decision into focus.

- Which support deadline, platform change, or consumer need gives us a reason to move?
- What else must change for the target to work in the environments we support?
- Which consumer must still work while old and new versions coexist?
- Would retiring an unused dependency avoid the migration altogether?

Confirm the relevant versions and constraints against authoritative release
or support information. Choose a compatible target and transition order.
Weigh adoption and operating costs, including any changes to licensing,
provenance, or ownership that affect the decision.

Match verification to the contract. For a build-tool update, a clean build
on the supported runner may settle the question. For a stored-format change,
check what the oldest supported reader does after the first new write.
Restoring an earlier executable may leave those records unreadable.

Update affected manifests, lockfiles, configuration, and operating guidance.
Exercise the supported uses before declaring the transition complete. Retire
temporary adapters when their last consumer moves. If the transition stays
open, name the remaining consumers, owner, and exit condition. Keeping the
current configuration can be the right outcome.
