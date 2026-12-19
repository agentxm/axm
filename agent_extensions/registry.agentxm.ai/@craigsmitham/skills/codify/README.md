# codify

Use `$codify` when a missed instruction can break something. The
[skill](src/SKILL.md) looks for work the system can eliminate, perform,
or check so that contributors can get the right result even if they
never see the reminder.

## Install

```sh
axm install @craigsmitham/skills/codify
```

The skill works on its own. The [software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
also includes skills for resolving conflicting requirements and simplifying
the design, along with a standing rule to minimize conceptual complexity.

## Try it

Invoke the skill directly. An opportunity question asks for recommendations
and leaves the repository unchanged.

```text
Where could we $codify the reminders in AGENTS.md and our release checklist?
```

Suppose both tell contributors to regenerate the API client after editing
the schema. Expect the assessment to trace how the client reaches consumers.
If every build can generate it from the schema, the manual step could go
away. If consumers need the generated files in a checkout, a check could
rebuild the client and flag stale output before merge.

Request a change to have the skill implement and verify it within scope.

```text
$codify client regeneration while keeping the checked-in client usable offline
```

For a check on generated files, expect evidence that changing the schema
alone exposes a stale client and that regenerating it clears the failure.
A change to an unrelated file should still pass. The diagnostic can give
the regeneration command. Keep the explanation of why the client ships
in the repository.

Sometimes a comment points to a design change. If every caller has to
remember to release a resource on error, a scoped API could handle cleanup
on both success and failure. A comment explaining when an operator should
retry a failed job may still be the best place for that judgment.

## Sources and rationale

- [Alexis King's Parse, don't validate](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/)
  illustrates how a type can carry a property that callers would otherwise
  have to establish repeatedly.
- [iComment](https://www.eecg.toronto.edu/~yuan/papers/icomment.html)
  illustrates why a disagreement between code and comments warrants
  investigating both.
- [Software Engineering at Google on static analysis](https://abseil.io/resources/swe-book/html/ch20.html)
  informs the emphasis on actionable feedback and the cost of false alarms.
- [OpenAI's harness engineering experience](https://openai.com/index/harness-engineering/)
  and the [ContextCov study](https://arxiv.org/abs/2603.00822) illustrate
  executable feedback for coding agents. Their results depend on the
  particular workflows and checks evaluated.

## License

MIT. The guidance and examples are original. Linked sources retain their
respective rights.
