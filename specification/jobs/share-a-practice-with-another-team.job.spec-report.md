---
generated_by: dotspec
type: job-spec-report
source: "../../specs/jobs/equip.job.spec.md#share-a-practice-with-another-team"
---
[AXM](<../axm.system.spec-report.md>) › [Jobs](<../axm.system.spec-report.md#jobs>)

# Share a practice with another team

## Job

Put my method within reach of its intended audience. I am done when a colleague can identify and obtain the right revision independently.

## Performer

[Author](<../axm.system.spec-report.md#author>)

## Situation

A colleague asks for the review method I have refined. They use a different agent and cannot attend every review with me.

## Supports

[Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Steps

### Identify the audience

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/equip.job.spec.md#identify-the-audience"} -->

Decide who should receive the method, what they need to use it and which material must stay local.

### Prepare a revision

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/equip.job.spec.md#prepare-a-revision"} -->

Identify what belongs in this release and check that it can be distinguished from earlier work.

**Applies here**

- [Unambiguous revisions](<#unambiguous-revisions>)

### Verify receipt

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/equip.job.spec.md#verify-receipt"} -->

Have a colleague obtain the intended revision using the instructions they will have when I am unavailable.

**Applies here**

- [Independent reuse](<#independent-reuse>)

## Outcomes

### Unambiguous revisions

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/equip.job.spec.md#unambiguous-revisions"} -->

Reduce the time a recipient needs to identify the revision I intended to share.

**Supported by**

- [Configured publication refuses extensions the workspace does not author](<../requirements/cli-publish-requires-established-authorship.requirement.spec-report.md>)
- [One failed publish preflight blocks the whole selection](<../requirements/cli-publish-preflight-blocks-the-whole-selection.requirement.spec-report.md>)
- [Prepared publication refuses changed bytes or file-selection policy](<../requirements/cli-publish-prepared-distribution-is-revalidated.requirement.spec-report.md>)
- [Publish an authored revision](<../features/publish-an-authored-revision.feature.spec-report.md>)
- [Publish preview reports the admitted publication set without distributing anything](<../requirements/cli-publish-preview-is-pure.requirement.spec-report.md>)

#### Applies to

[Prepare a revision](<#prepare-a-revision>)

### Independent reuse

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/equip.job.spec.md#independent-reuse"} -->

Reduce the number of times a recipient needs help from the author to obtain a usable revision.

#### Applies to

[Verify receipt](<#verify-receipt>)

## Open questions

How do recipients decide whether a revision fits their constraints?

## Evidence

The situation and outcomes are hypotheses. Compare an author’s intended distribution with a recipient’s account of finding and obtaining the right revision. Ask where they needed help.

---

[View source](<../../specs/jobs/equip.job.spec.md#share-a-practice-with-another-team>)
