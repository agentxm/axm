# prune

Reduce what a team needs to maintain and operate.

Use `$prune` to find and remove code, configuration, and dependencies that
have outlived their purpose. The [skill](src/SKILL.md) checks who still
depends on each candidate before removing it. It then verifies that
supported uses still work and shows which upkeep disappeared. Retiring a
supported capability requires your authorization.

## Prune or simplify?

Both skills can delete code. Choose by the work you want to eliminate.
Suppose a nightly import uses a new parser, but operators still use the old
one to replay failed rows. Both paths validate customer IDs.

- **Prune** asks whether you can stop maintaining the old parser. Keep it
  if the replacement turns customer ID `007` into `7` during replay.
- **Simplify** asks how to make the next validation change easier. If the
  same rule applies to both paths, they could share it while keeping
  separate error handling.

## Install

```sh
axm install @craigsmitham/skills/prune
```

This skill works on its own. The [software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
includes `simplify`, other maintenance skills, and a standing rule to
minimize conceptual complexity.

## Try it

Invoke the skill directly. Ask for opportunities to get recommendations
and tradeoffs without edits.

```text
What could we safely $prune from the importer?
```

Expect the skill to flag the replay procedure in the runbook, even if no
code calls the old parser. Keep the parser until operators can recover
the right record for `007` and have switched to the new procedure.

Once the migration is complete, request a change to have the skill
implement and verify it.

```text
$prune the old parser now that replay has migrated to the new one
```

Expect the skill to remove the parser and any dependencies, flags, and
fixtures used only by that parser. It should keep the test that protects
leading zeros and show how it verified both nightly imports and replay.

If you also installed `simplify`, you can request both outcomes together.

```text
$prune obsolete import paths and $simplify validation in the remaining ones
```

## Sources and inspiration

- [Parnas on extension and contraction](https://users.ece.utexas.edu/~perry/education/SE-Intro/parnas.pdf)
  informs the goal of leaving a coherent working system after removal.
- SWEBOK's guidance on [maintenance](https://swebokwiki.org/Chapter_5:_Software_Maintenance)
  and [retirement](https://swebokwiki.org/Chapter_5:_Software_Maintenance#Retirement)
  informs the distinction between removing an implementation and ending
  support for a capability.
- [Fowler's refactoring catalog](https://refactoring.com/catalog/) illustrates
  ways to remove unnecessary code while preserving behavior.
- [Google's deprecation guidance](https://abseil.io/resources/swe-book/html/ch15.html)
  informs the checks for remaining consumers and incomplete migrations.

These instructions are an original synthesis. The techniques are examples.

## License

MIT. Linked sources retain their respective rights. No source text or code is
vendored in this package.
