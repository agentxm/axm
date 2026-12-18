# Minimize conceptual complexity

This [standing rule](src/RULE.md) asks coding agents to reconsider the
existing design before adding a concept, mechanism, or special case.
When a change introduces substantial complexity, expect an explanation
of why a simpler design would fall short.

## Install

```sh
axm install @craigsmitham/rules/minimize-conceptual-complexity
```

With instruction management enabled, look for “Minimize conceptual complexity”
in the managed Rules section of the workspace instructions. No invocation
is needed.

The rule works on its own. The
[software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
adds skills for focused maintenance work. The
[SDLC pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/sdlc)
adds lifecycle knowledge and skills for testing and delivery.

## Try it

Ask “Add a third import format that uses the existing customer ID policy.”

Suppose the validator accepts a CSV row and the second importer already
constructs a fake CSV row to reuse it. A third importer could copy that
workaround. Instead, the validator could accept the customer ID directly.
Each parser would extract the ID from its own format, and a change to the
shared policy would still take one edit.

Now suppose the third format must also carry a signed record. A signature
check belongs with the format that requires it. Folding it into the ID
validator would force every caller to understand an unrelated requirement.

## Sources and inspiration

- The [Scheme report's introduction](https://standards.scheme.org/corrected-r7rs/r7rs-Z-H-2.html)
  inspired the opening question about limitations that make an addition
  seem necessary.
- Martin Fowler's [example of preparatory refactoring](https://martinfowler.com/articles/preparatory-refactoring-example.html)
  illustrates Kent Beck's advice to reshape the existing code so the
  requested change becomes straightforward.
- Daniel Jackson's [Towards a Theory of Conceptual Design for Software](https://people.csail.mit.edu/dnj/articles/concept-essay-onward-2015.pdf)
  informs the balance between eliminating redundant concepts and keeping
  distinct purposes separate.
- Russ Cox's [Experiment, Simplify, Ship](https://go.dev/blog/experiment)
  shows how a new operation can simplify the system overall by replacing
  work that many callers previously repeated.
- React's [Choosing the State Structure](https://react.dev/learn/choosing-the-state-structure)
  illustrates how deriving values from a single source and representing
  mutually exclusive states can prevent contradictions.
- The [Rust RFC template](https://github.com/rust-lang/rfcs/blob/main/0000-template.md#rationale-and-alternatives)
  and [Google's code review guidance](https://google.github.io/eng-practices/review/reviewer/looking-for.html#complexity)
  inform the expectation that substantial additions have a present need
  and a rationale for choosing them over simpler alternatives.

## License

MIT. The rule and examples are an original synthesis. Linked sources retain
their respective rights.
