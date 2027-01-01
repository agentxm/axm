# Software Development Lifecycle knowledge

Use the [bundle index](src/index.md) to follow a change from a user need through implementation, testing, release, and observation in production. It also links to all seven discipline indexes.

Use [Delivering a software change](src/release-engineering/foundations/delivering-a-software-change.md) for the Implement → Land → Release → Confirm cycle and measures of delivery performance. For test design and suite review, start at the [testing index](src/testing/index.md). For a fresh implementation of existing checks, see [Rebuilding a test suite](src/testing/rebuilding-a-test-suite.md). The SDLC pack installs the bundle with the delivery, testing, and rebuild-tests skills.

```sh
axm install @craigsmitham/packs/sdlc
axm knowledge concepts get '@craigsmitham/knowledge/sdlc#release-engineering/foundations/delivering-a-software-change'
```

## License and attribution

The release-engineering section retains CC-BY-4.0, and each of its concepts declares that license in its frontmatter. The six other discipline sections and shared navigation use CC-BY-SA-4.0. A concept that draws on outside work lists it in `sources`, and `generated` names the tool that drafted it. Credits and discipline logs accompany the material.

## Concept status

A concept marked `status: draft` is new or substantially rewritten, and a review or source check of its current content is still outstanding. You can use it, and it may still change. The [bundle log](src/log.md) records each review and names any concept that remains a draft.
