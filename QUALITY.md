# AXM CLI quality

Use these attributes to choose a design and decide what evidence would justify it.

| Attribute                                                   | Goal and strategy                                                                                                                                                                       |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Performance](quality/performance.md)                       | Minimize how long the user waits. Measure launch to exit for ordinary commands and time to a usable prompt for interactive work. Compare the same action at 25 and 50 mixed extensions. |
| [Functional correctness](quality/functional-correctness.md) | Deliver the requested outcome. Check the command result against the resulting workspace, including native projections and packages pulled in by Packs.                                  |
| [Maintainability](quality/maintainability.md)               | Make a routine feature change easy to follow. Give each decision one owner and let related command paths use it.                                                                        |
| [Testability](quality/testability.md)                       | Make consequential behavior cheap to exercise and failures easy to diagnose. Choose the smallest boundary that can expose the failure.                                                  |
| [Operational safety](quality/operational-safety.md)         | Protect the user's workspace and authority. Bound what AXM may write or activate, and preserve the user's work when an operation fails.                                                 |
| [Observability](quality/observability.md)                   | Explain a command's decision, outcome, and user-visible wait. Show which conclusions the capture supports and where evidence is missing.                                                |

Among designs that deliver the accepted outcome within their authority, prefer the one
a contributor can change and verify most easily. Before adding a cache, diagnostic, or
verification gate, name the user-visible failure or
measured budget it protects and the owner who will maintain it. Use design review for a
tradeoff, a reproducible benchmark for a work or time budget, and an executable specification
for a product guarantee. Accepted obligations follow the
[specification contract](contributing/guides/executable-specifications.md).
