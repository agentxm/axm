# assess

Assess the quality of a codebase or specified scope in light of its intended purpose, requirements, and context.

Install the [skill](src/SKILL.md) on its own.

```bash
axm install @craigsmitham/skills/assess
```

Try `$assess our importer's error reports from the perspective of someone
correcting a rejected file`.

A report that identifies the row, column, and invalid value helps the user
find the problem. If it labels every date error “invalid” without giving
the accepted format, the user still has to guess how to fix it. A useful
assessment explains both observations and why showing the expected format
would help. It also identifies what the evidence leaves open, such as
whether users can correct the file on their first retry.

## Usage

Invoke the skill directly with the subject and any context that matters.

```text
$assess the quality of our checkout flow
$assess the reliability of the tests in src/importers/
$assess the setup guide for someone installing the tool for the first time
$assess this repository and recommend maintenance priorities before release
```

The result explains how well the subject serves its purpose, which qualities
are worth preserving, and where a change would make the most difference.
It can also explain why the current design is sufficient. The subject and
work tracker stay unchanged.

The [software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
adds skills for making targeted changes and a standing rule to minimize
conceptual complexity.

```bash
axm install @craigsmitham/packs/software-maintenance
```

## Sources and inspiration

- [SEI's technical-debt recommendations](https://www.sei.cmu.edu/blog/5-recommendations-to-help-your-organization-manage-technical-debt/)
  inform visibility, prioritization, tradeoffs, and contextual measurement.
- [SWEBOK's maintenance chapter](https://swebokwiki.org/Chapter_5:_Software_Maintenance)
  informs coverage of correction, adaptation, prevention, migration, and retirement.
- [NIST SSDF](https://csrc.nist.gov/projects/ssdf) informs risk-based security
  maintenance and prevention of recurring weaknesses.
- [DORA's test-automation guidance](https://dora.dev/capabilities/test-automation/)
  informs the quality and upkeep of engineering feedback.
- [Google SRE's account of toil](https://sre.google/sre-book/eliminating-toil/)
  informs investigation of recurring operational work.

These sources inform an original synthesis, not a comprehensive audit standard
or a validated scoring model. Evidence from actual use determines the limits
of any claim about this skill's effectiveness.

## License

MIT. Linked sources retain their respective rights; no source text or code is
vendored in this package.
