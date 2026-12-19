# Software maintenance

A standing rule to minimize conceptual complexity and eleven explicitly invoked skills for software maintenance.

Keep software dependable, supportable, understandable, and economical to change
by selecting worthwhile maintenance, preserving live obligations, and verifying
the resulting benefit. The pack supports correction, adaptation, prevention,
and improvement across code and its supporting machinery.

The [rule](https://github.com/craigsmitham/agent-extensions/tree/main/rules/minimize-conceptual-complexity)
guides everyday changes through the workspace instructions. For a deeper
review, ask “Where could we $simplify our configuration system?” Look for
decisions that could disappear or move to one owner, together with an
example that tests whether two policies really belong together.

Each skill is self-contained and individually installable.

## Install

```bash
axm install @craigsmitham/packs/software-maintenance
```

Install an individual skill when only its outcome is needed:

```bash
axm install @craigsmitham/skills/modularize
```

## Choose an outcome

All skill identities are under `@craigsmitham/skills/`.

| Skill | Choose it when… | Desired outcome |
| --- | --- | --- |
| `assess` | You want to know how well something serves its purpose. | A read-only judgment of quality grounded in evidence, including strengths, weaknesses, and worthwhile improvements. |
| `align` | A reference has changed or code has drifted from it. | Verified conformance to requirements and fidelity to the intent of guidance, with permitted choices preserved and discrepancies visible. |
| `reconcile` | Related parts disagree and you need to determine which should change. | Agreement on shared facts and behavior, with intentional differences preserved and unresolved conflicts visible. |
| `codify` | A missed comment, agent instruction, or checklist item can cause an error. | Fewer steps to remember, with required behavior built into the design, automated, or mechanically checked. |
| `stabilize` | Behavior, tests, builds, or environments are unreliable or materially weak. | Dependable behavior and trustworthy feedback under the conditions that exposed the weakness. |
| `refresh` | Dependencies, platforms, toolchains, or external contracts are changing. | A supportable configuration that preserves compatibility throughout migration and recovery. |
| `prune` | Elements no longer justify their continued presence. | Less upkeep for a system that still supports required uses, including recovery. |
| `simplify` | A supported capability is harder to understand, use, or change than it needs to be. | Fewer concepts to understand and fewer edits to coordinate, with supported behavior preserved. |
| `modularize` | Changes spread across unrelated responsibilities. | Related decisions stay together, and each module can change without exposing its internal decisions to others. |
| `generalize` | An assumption prevents a capability from serving a related case. | A broader range of uses with the guarantees existing callers rely on. |
| `improve` | A selected quality could better serve users, maintainers, or operators. | A worthwhile gain over a representative baseline, with costs, tradeoffs, and uncertainty made clear. |

Use `align` when a known requirement governs the change. Use `reconcile`
when the schema, examples, and implementation disagree and any of them
could be wrong. If they already agree but updating them takes too much
work, use `simplify`.

For example, if the API schema and client disagree, use `reconcile` to
establish which behavior consumers should get. If they agree today only
because contributors remember to regenerate the client, use `codify` to
make that step automatic or catch stale output.

Stabilization restores dependable behavior or feedback. Improvement advances a
selected quality. Refresh responds to an evolving environment. Pruning removes
expendable elements, simplification reduces the burden of retained capabilities,
and modularization improves independent change. Generalization lets a
capability serve more cases. The requested outcome determines which skill
to use and when the work is complete.

## Ask for opportunities or action

Name the scope and the outcome or constraints that matter. A question about
opportunities requests findings and recommendations. A request to make a change
requests implementation and verification within that scope. Mentioning a skill
in an opportunity question does not authorize edits.

For a read-only judgment of quality, try `$assess our checkout flow for
first-time buyers`. The assessment explains what works well, where buyers
may struggle, and how strong the evidence is. It leaves the checkout flow
and work tracker unchanged.

The other skills support both kinds of request.

| Find opportunities | Direct request |
| --- | --- |
| `Where does our API need to $align with the published error contract?` | `$align our API error responses with the published contract` |
| `Where do our API schema and examples disagree? Use $reconcile to investigate.` | `$reconcile pagination across the v2 API, schema, tests, and docs` |
| `Where could we $codify the instructions in AGENTS.md?` | `$codify client regeneration while preserving offline use` |
| `Where could we $stabilize our build and test pipeline?` | `$stabilize the intermittent failures in our build and test pipeline` |
| `What opportunities do we have to $refresh our runtime and dependencies?` | `$refresh our runtime and dependencies to a compatible supported configuration` |
| `What could we safely $prune from our legacy import pipeline?` | `$prune the retired importer and its exclusive supporting machinery` |
| `Where could we $simplify our configuration system?` | `$simplify the configuration system while preserving supported overrides` |
| `What opportunities do we have to $modularize the billing area of our app?` | `$modularize billing so pricing changes remain independent of delivery details` |
| `What assumptions make it hard to $generalize billing for quarterly plans?` | `$generalize billing to support monthly and quarterly plans` |
| `How could we $improve the importer's memory use?` | `$improve the importer's memory use without sacrificing required throughput` |

Each skill requires explicit invocation. Codex receives
`policy.allow_implicit_invocation: false` in `agents/openai.yaml`; the skill
frontmatter also declares `disable-model-invocation: true` for hosts supporting
that setting. Use the host's direct skill invocation control as appropriate.

## Maintenance practice

The default loop is: assess the need, establish sufficient confidence, perform
a bounded intervention, verify the benefit, and reconsider the remaining work.
Enter at the point justified by the task. Urgent failures may take precedence;
an understood local change may need only brief assessment.

The [maintenance guide](guides/maintaining-a-codebase.md) explains conditional
sequencing, prioritization, recurring use, and completion. It is optional reader
guidance. Each installed skill carries its own essential decision criteria and
does not depend on this README or another skill being available.

Across the pack, a useful result:

- Preserves applicable requirements, intended behavior, and live obligations.
- Addresses a concrete risk, recurring burden, lifecycle change, or quality goal.
- Accounts for transition, operating, coupling, and ownership costs.
- Uses evidence proportionate to the intervention and the claim.
- Completes affected configuration, tests, documentation, and transitional work.
- Distinguishes demonstrated gains, expected benefits, and unresolved uncertainty.

A justified no-change result is successful. Structural checks and source
review establish bounded properties of the packages; they do not prove the
skills' behavioral effectiveness or guarantee codebase health.

## Companion skills and migration

Use `reuse` to adopt an existing capability and `spot-sprawl` to assess
avoidable maintenance burden. Both are available separately.

Version 0.7.0 adds `codify` to reduce reliance on written instructions. See the
[changelog](CHANGELOG.md) for exact membership and retention instructions.
Existing direct installations can retain companion skills independently of
pack membership. The discipline packs and their knowledge remain separately
scoped; this pack does not rely on their placeholder skills.

## Sources and rationale

This is an original synthesis of complementary practices:

- [SWEBOK: Software Maintenance](https://swebokwiki.org/Chapter_5:_Software_Maintenance)
  informs the breadth of maintenance and its migration and retirement concerns.
- [SEI's technical-debt recommendations](https://www.sei.cmu.edu/blog/5-recommendations-to-help-your-organization-manage-technical-debt/)
  inform visibility, prioritization, tradeoffs, and contextual measures.
- [DORA's test automation](https://dora.dev/capabilities/test-automation/) and
  [small batches](https://dora.dev/capabilities/working-in-small-batches/)
  inform trustworthy feedback and bounded interventions.
- [NIST SSDF](https://csrc.nist.gov/projects/ssdf) informs security maintenance
  and learning from root causes.
- [Software Engineering at Google](https://abseil.io/resources/swe-book)
  informs dependency management, deprecation, and consumer migration.

The original pack drew organizational inspiration from
[Peter Drucker's renewal practices](https://drucker.institute/wp-content/uploads/2018/08/Reading_Drucker-on-Creating-an-Innovative-Culture.pdf).
That inspiration remains relevant to purposeful abandonment and improvement.
The choice and ordering of skills reflect this pack's design.
Each skill’s README explains its own sources and their limits.

## License

The pack metadata and documentation are MIT-licensed. Each member retains its
declared license. Linked sources retain their respective rights; no source text
or code is vendored here.
