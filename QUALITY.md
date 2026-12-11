# AXM CLI quality

Use these five attributes to choose a design and decide what evidence would justify it.

| Attribute                                                   | Goal and strategy                                                                                                                                                                       |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Performance](quality/performance.md)                       | Minimize how long the user waits. Measure launch to exit for ordinary commands and time to a usable prompt for interactive work. Compare the same action at 25 and 50 mixed extensions. |
| [Functional correctness](quality/functional-correctness.md) | Deliver the requested outcome. Check the command result against the resulting workspace, including native projections and packages pulled in by Packs.                                  |
| [Maintainability](quality/maintainability.md)               | Make a routine feature change easy to follow. Give each decision one owner and let related command paths use it.                                                                        |
| [Testability](quality/testability.md)                       | Make consequential behavior cheap to exercise and failures easy to diagnose. Choose the smallest boundary that can expose the failure.                                                  |
| [Operational safety](quality/operational-safety.md)         | Protect the user's workspace and authority. Bound what AXM may write or activate, and preserve the user's work when an operation fails.                                                 |

When designs compete, first establish that each delivers the accepted outcome within its
authority. Prefer the one a contributor can change and verify most easily. Extra machinery
for speed earns its place through a measured improvement on a named workflow. The linked
pages guide those decisions. Accepted product obligations live in the
[executable specifications](contributing/guides/executable-specifications.md).
