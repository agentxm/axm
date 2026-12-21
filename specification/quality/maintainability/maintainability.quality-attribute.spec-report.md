---
generated_by: dotspec
type: system-quality-attribute-spec-report
source: "../../../specs/quality/maintainability/maintainability.quality-attribute.spec.md#maintainability"
---
[AXM](<../../axm.system.spec-report.md>) › [Quality attributes](<../../axm.system.spec-report.md#quality-attributes>)

# Maintainability

## Definition

A contributor adding support for an extension kind should be able to find the decision that
needs to change, understand its lifetime, and use it from the affected commands. Keep the
feature, its types, and its behavioral evidence together. Package boundaries make dependencies
and ownership visible. [Package architecture](<../../../docs/architecture/package-architecture.md>).

Apply DRY to a decision when two commands interpret the same fact under the same rules.
Give that interpretation one owner. Similar-looking code can serve different rules. Share
it when the callers also agree on meaning, lifetime, and failure behavior.

**Example.** A feature needing two workspace readers can ask both for their answers. The
executor owns read lifetime, the readers own what observations prove, and the transaction
owns write admission and rollback. When a feature has to carry another owner's cached decision through an unrelated layer,
choose a freshness mode, or remember cleanup, try removing the handoff. Let both callers
ask the owner directly and check that it still decides once per valid lifetime. [Workspace execution](<../../../docs/architecture/workspace/execution.md>).

For a design review, walk one ordinary feature change through the proposed interfaces.
Identify the decisions the author must make and the modules that must change together.
An abstraction earns its cost when that walkthrough gets simpler or it protects an
identified invariant.

---

[View source](<../../../specs/quality/maintainability/maintainability.quality-attribute.spec.md#maintainability>)
