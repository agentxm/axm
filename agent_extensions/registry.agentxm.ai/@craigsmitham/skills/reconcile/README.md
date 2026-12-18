# reconcile

Detect and resolve unintended divergence across a codebase or specified scope while preserving legitimate differences.

Use this [skill](src/SKILL.md) when code, tests, configuration, schemas,
examples, or operating instructions disagree and you need to determine
which should change.

## Install

```bash
axm install @craigsmitham/skills/reconcile
```

Invoke the skill explicitly. It works on its own.

## Try it

Ask for findings and recommendations without edits.

```text
Where have our API docs, schema, and behavior drifted apart? Use $reconcile to investigate.
```

Suppose the v2 reference says a request without a page size returns up to
25 items. The schema declares a default of 50, and a tutorial explicitly
requests 10. The discrepancy affects clients that omit the page size.
The tutorial illustrates an override and can stay as written.

If the approved v2 contract specifies 50, request the correction.

```text
$reconcile pagination across the v2 API, schema, tests, and docs. Preserve v1 behavior.
```

With enough records to fill a page, a v2 request that omits the page size
should return 50 items. An explicit request for 10 should still return 10.
The result should show which claims or behaviors changed, how the default
was verified, and why the v1 and tutorial examples may differ.

When no evidence settles the default, expect the conflict, its impact,
and the decision still needed. The newest file or the most common value
can be wrong.

## Preventing recurrence

A shared definition or a focused check can help when the same discrepancy
keeps returning. For example, a contract test could compare the documented
default with a response to a request that omits the page size. A one-time
correction may be enough when the cost of keeping a check current would
outweigh the risk of future drift.

## Software maintenance pack

The [software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
includes `reconcile` again starting with 0.6.0. It also provides skills for
aligning software with known requirements and simplifying the upkeep of
shared knowledge.

```bash
axm install @craigsmitham/packs/software-maintenance
```

## License

MIT. The instructions and explanatory prose are original. No third-party
text or code is vendored in this package.
