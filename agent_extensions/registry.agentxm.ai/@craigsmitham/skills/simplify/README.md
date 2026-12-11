# simplify

Simplify a supported capability by reducing the concepts a contributor must understand and the decisions they must change in multiple places.

Use this skill when useful capabilities require unnecessarily burdensome
implementation. The self-contained [skill](src/SKILL.md) weighs alternatives
against actual contracts and total maintenance cost.

## Usage

Invoke directly with the scope, burden, and obligations that matter.
Automatic model invocation is disabled through the supported native settings.

An opportunity question requests findings and recommendations without edits:

```text
What opportunities do we have to $simplify our configuration system?
```

A direct change request asks for implementation and verification:

```text
$simplify the importer using the capabilities of our adopted parser
$simplify the configuration pipeline while preserving supported overrides
$simplify this shared abstraction so independent policies can remain independent
```

## What a useful result looks like

Ask `$simplify index updates without changing rollback behavior`. Suppose
three writers each decide whether to refresh an index. A simpler design
might let the existing transaction publish it once. Expect a trace showing
who now decides, which caller flags disappear and how to verify that two
independent transactions can still succeed or fail separately.

The [software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
also supplies a standing rule for everyday changes and six other skills.
This skill works independently.

## Boundaries and evidence

Pruning decides what can disappear; simplification reduces the burden of
retained capabilities. Modularization improves independent change and can
justify additional structure. The requested outcome determines the task even
when the techniques overlap.

Trace the last supported override change from its definition to the callers
that used it. If two callers promise identical precedence, a common resolver
could make the next change local. Check whether either caller owns a
different rule before coupling them.
An abstraction with accumulated exceptions may be simpler when narrowed or
inlined. Broader applicability requires concrete intended cases.

Compare the result with retention, accounting for transition effort, consumer
coupling, operations, and ownership. Fewer lines or dependencies do not establish
benefit if complexity moves elsewhere. A useful result explains what became
easier to understand, maintain, or operate, with proportionate evidence and
visible uncertainty.

The standalone `reuse` and `reconcile` skills remain useful for narrower
requests. This skill requires neither to be installed or invoked.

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

MIT. Linked sources retain their respective rights; no source text or code is
vendored in this package.
