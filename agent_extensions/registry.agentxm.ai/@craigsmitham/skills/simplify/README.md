# simplify

Make supported software easier to understand, use, and change.

Use `$simplify` when changing one rule requires coordinated edits across
callers or keeping several copies of state in sync. The [skill](src/SKILL.md)
looks for decisions and concepts that can disappear while preserving
supported behavior. A simpler design can use more code if it leaves the
next contributor with less to understand or change.

## Simplify or prune?

Both skills can delete code. Choose by the work you want to eliminate.
Suppose a nightly import uses a new parser, but operators still use the old
one to replay failed rows. Both paths validate customer IDs.

- **Simplify** asks how to make the next validation change easier. If the
  same rule applies to both paths, they could share it while keeping
  separate error handling.
- **Prune** asks whether you can stop maintaining the old parser. Keep it
  if the replacement turns customer ID `007` into `7` during replay.

## Install

```sh
axm install @craigsmitham/skills/simplify
```

This skill works on its own. The [software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
includes `prune`, other maintenance skills, and a standing rule to
minimize conceptual complexity.

In Claude Code, a [project skill takes precedence](https://code.claude.com/docs/en/skills#resolve-skills-that-share-a-name)
over the bundled [`/simplify` cleanup review](https://code.claude.com/docs/en/commands).
Check `/skills` to confirm this skill loaded.

## Try it

Invoke the skill directly. Ask for opportunities to get recommendations
and tradeoffs without edits.

```text
Where could we $simplify customer ID validation in the importer?
```

Expect a walkthrough showing where a change to the ID format would require
edits today and which edits a new design would eliminate. If the rules
only happen to agree today, keeping them separate may be simpler.

Request a change to have the skill implement and verify it within scope.

```text
$simplify index updates without changing rollback behavior
```

Suppose three writers each decide whether to refresh an index. The
transaction could publish it once. Expect to see which caller flags
disappeared and evidence that two transactions writing the same path
can still commit or fail independently.

If you also installed `prune`, you can request both outcomes together.

```text
$prune obsolete import paths and $simplify validation in the remaining ones
```

## Sources and inspiration

- [Fowler's YAGNI](https://martinfowler.com/bliki/Yagni.html) informs the costs
  of speculative capabilities while preserving investment in changeability.
- [Metz's The Wrong Abstraction](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction)
  informs useful duplication and removal of abstractions that entangle policies.
- [Google's dependency-management guidance](https://abseil.io/resources/swe-book/html/ch21.html)
  informs contractual fit and ongoing costs of reuse.
- [Fowler's refactoring workflows](https://martinfowler.com/articles/workflowsOfRefactoring/fallback.html)
  inform small, verifiable structural changes.

The instructions are an original synthesis. The sources do not establish a
universal preference for fewer abstractions or prove this skill's effectiveness.

## License

MIT. Linked sources retain their respective rights. No source text or code is
vendored in this package.
