# Rebuild tests

Can a faster checkout suite still catch a double charge? `rebuild-tests`
designs a fresh suite from the behaviors your tests protect, runs both
suites against the same code, and replaces the original only when the
evidence supports the change.

## Install

```sh
axm install @craigsmitham/skills/rebuild-tests
```

The skill works on its own. The [SDLC pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/sdlc)
also includes it, along with guidance for test design and delivery.

## Try one area first

Start with an existing suite that runs locally and costs you time to run
or maintain. The agent needs to run the project's test commands and edit
tests. Invoke the skill explicitly with a path from your repository.

```text
$rebuild-tests packages/checkout
```

You can name a package, module, feature, directory, or suite. Running
`$rebuild-tests` without a scope covers the **entire repository**. Allow
time for repeated runs of both suites.

Suppose every pricing example starts a browser. The agent might move those
examples into fast calculation tests and keep a checkout test that verifies
the amount actually charged. It then checks what happens if a customer
retries a payment. A success screen alone can hide a second charge.

Here's one possible result.

> **Unchanged — checkout.** The replacement ran faster, but when I disabled
> duplicate protection in a temporary copy, only the original suite caught
> the second charge. I kept the original tests.

## How the agent decides

The agent compares fault detection, speed, determinism, isolation, and
maintenance effort. It can replay past defects or deliberately introduce
faults in disposable copies. A higher coverage percentage alone cannot
show that a regression is still detectable. To adopt a replacement, the
agent must demonstrate a meaningful gain in at least one area, preserve
protection against consequential failures, and find no material regression
in the other areas.

| Verdict | What you get |
| --- | --- |
| **Improved** | A reviewable diff with the replacement tests and any necessary fixture or harness changes. |
| **Unchanged** | The original suite and an explanation of what the replacement missed or why the gain was too small. |
| **Inconclusive** | The original suite and an explanation of what prevented a fair comparison, such as an unavailable test database. |

The agent preserves production code and your existing edits. It summarizes
the comparison in chat and cleans up temporary suites, notes, and measurements.

See the [full procedure](src/SKILL.md) and [Fin’s original experiment](https://fin.ai/blog/should-you-rewrite-your-whole-test-suite).
