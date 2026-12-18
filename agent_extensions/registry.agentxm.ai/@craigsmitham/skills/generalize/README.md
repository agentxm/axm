# generalize

Generalize a codebase or a specified part to support a broader, coherent family of cases.

Install the [skill](src/SKILL.md) on its own.

```bash
axm install @craigsmitham/skills/generalize
```

Try `$generalize billing to support monthly and quarterly plans`. If billing
assumes every period lasts one month, the calculation can use the plan's
billing period. Existing monthly callers keep their defaults. Evidence from
both plans should show that invoices cover the correct dates and that each
period is billed once.

## Usage

Invoke this skill directly during maintenance. Automatic model invocation is
disabled through the supported native settings.

Invoke it with a codebase, component, or concern; include intended reuse when
known. For example:

An opportunity question requests findings and recommendations without edits:

```text
What opportunities do we have to $generalize the exporter for the specified formats?
```

A direct change request asks for implementation and verification:

```text
$generalize the exporter for the additional formats in the specification
$generalize src/importers/ so the import logic can serve other record types
$generalize the retry behavior shared by our service clients
```

## Sources and inspiration

The wording is an original synthesis of these perspectives, rather than a
quotation or a prescribed implementation of any one author's method:

- **Bertrand Meyer — [From Structured Programming to Object-Oriented Design:
  The Road to Eiffel, §3.6](https://se.inf.ethz.ch/~meyer/publications/structured/road.pdf).**
  Generalization develops a working component for reuse beyond the project
  that first needed it. This supplies the skill's central purpose.
- **David Musser and Alexander Stepanov — [Generic Programming, especially
  §5](https://stepanovpapers.com/genprog.pdf).** General algorithms emerge from
  concrete ones by identifying the assumptions needed for their guarantees.
  This informs the emphasis on essential properties and preserved behavior.
- **James Dehnert and Alexander Stepanov — [Fundamentals of Generic Programming](https://www.stepanovpapers.com/DeSt98.pdf).**
  A capability can serve more uses by requiring fewer properties of its inputs.
- **MIT 6.031 — [Designing Specifications](https://web.mit.edu/6.031/www/sp20/classes/07-designing-specs/).**
  Relaxing a precondition can admit new inputs while preserving the guarantees
  callers have for inputs that were already valid.
- **David Parnas — [Designing Software for Ease of Extension and
  Contraction](https://users.ece.utexas.edu/~perry/education/SE-Intro/parnas.pdf).**
  Program families have common aspects and meaningful variations, including
  subsets and extensions. This informs the broader family of related cases.
- **John Ousterhout — [Modular Design](https://web.stanford.edu/~ouster/cgi-bin/cs190-winter18/lecture.php?topic=modularDesign).**
  Somewhat general-purpose interfaces can serve other uses while remaining
  simple and convenient for current needs. This informs simplicity of use.
- **Martin Fowler — [Yagni](https://martinfowler.com/bliki/Yagni.html).**
  Speculative capabilities carry costs; making software easier to change
  remains worthwhile. This informs the boundary set by intended reuse.
- **Sandi Metz — [The Wrong Abstraction](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction).**
  Shared code can entangle distinct ideas as it accumulates exceptions.
  This informs the requirement that the family of cases be coherent.

These perspectives differ in how much generality they encourage. The skill
leaves the choice of abstraction and implementation technique to the caller
and model.

## Software maintenance pack

The [software maintenance pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/software-maintenance)
includes `generalize` again starting with 0.5.0. The pack adds other maintenance
skills and a standing rule to minimize conceptual complexity.

```bash
axm install @craigsmitham/packs/software-maintenance
```

## License

MIT. The linked sources retain their respective rights; no source text or code
is vendored in this package.
