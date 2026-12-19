/**
 * Shared executable-specification contract.
 *
 * One metadata contract, one classification lens, one set of controlled
 * vocabularies, and one shared product-goal registry for every AgentXM
 * specification corpus. Each repository keeps its own specification files,
 * local product goals, and local placement rules; only this contract and the
 * shared goal identities cross the repository boundary.
 *
 * Metadata is data. Every specification file exports one `specification`
 * constant built with `defineSpecification`: a literal object carrying only
 * the cross-method information that discovery, conformance, and reporting
 * need. It never wraps or replaces native test-framework constructs, and
 * catalog tooling reads it statically without executing the specification.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Schema from "effect/Schema";

/**
 * The review lens a specification is classified by. Classification selects
 * the review expertise and quality criteria the obligation most needs; it
 * does not determine priority, acceptance, subject, or verification method.
 *
 * - `functional`: responses, transformations, rules, and observable
 *   capabilities;
 * - `quality`: a measurable degree such as performance, reliability,
 *   security, or installability, named by `characteristic`;
 * - `constraint`: a genuine restriction on solution, environment,
 *   technology, or operation;
 * - `external-conformance`: an obligation adopted from a named law,
 *   standard, contract, or interface;
 * - `human-factors`: capabilities and qualities arising from people, tasks,
 *   accessibility, ergonomics, or context of use; and
 * - `process`: an obligation on development, delivery, operation, support,
 *   migration, or retirement.
 */
export const SPECIFICATION_CLASSES = [
  "functional",
  "quality",
  "constraint",
  "external-conformance",
  "human-factors",
  "process",
] as const;

export type SpecificationClass = (typeof SPECIFICATION_CLASSES)[number];

/**
 * How a specification participates in the product contract and its reading
 * paths. Experience specifications describe tasks in product language,
 * interface specifications state public machine-consumable contracts, and
 * supporting specifications state subordinate system or engineering
 * obligations.
 */
export const SPECIFICATION_ROLES = ["experience", "interface", "supporting"] as const;

export type SpecificationRole = (typeof SPECIFICATION_ROLES)[number];

/**
 * Where the specification's default execution observes the system.
 * Additional boundary-specific executions bind their own evidence to the
 * same requirement identity.
 */
export const EXECUTION_BOUNDARIES = [
  "memory",
  "process",
  "binary",
  "packed-artifact",
  "installed",
  "platform",
  "published-artifact",
  "deployed",
  "repository",
] as const;

export type ExecutionBoundary = (typeof EXECUTION_BOUNDARIES)[number];

/** When this specification's evidence is selected by default. */
export const EXECUTION_SELECTIONS = [
  "per-change",
  "platform-matrix",
  "scheduled",
  "release-candidate",
  "post-deployment",
] as const;

export type ExecutionSelection = (typeof EXECUTION_SELECTIONS)[number];

/**
 * Known testing methods. The vocabulary is extensible: a method not listed
 * here is accepted when it is a lowercase kebab identifier, so a new or
 * combined method never needs a contract change before use.
 */
export const KNOWN_SPECIFICATION_METHODS = [
  "example",
  "decision-table",
  "property",
  "model",
  "contract",
  "conformance-matrix",
  "golden-output",
  "measurement",
  "static",
  "smoke",
  "manual",
  "review",
] as const;

export type KnownSpecificationMethod = (typeof KNOWN_SPECIFICATION_METHODS)[number];

/**
 * Methods whose evidence is produced by a person rather than a runner. A
 * specification whose methods are all unverifiable is reported as unverified
 * by the harness; it is never reported as passing.
 */
export const UNVERIFIABLE_SPECIFICATION_METHODS: readonly KnownSpecificationMethod[] = [
  "manual",
  "review",
];

/**
 * Known quality characteristics. Required for `quality`-class specifications
 * and permitted elsewhere; extensible under the same identifier rule as
 * methods.
 */
export const KNOWN_QUALITY_CHARACTERISTICS = [
  "installability",
  "compatibility",
  "performance",
  "security",
  "privacy",
  "reliability",
  "availability",
  "maintainability",
  "observability",
  "accessibility",
  "usability",
] as const;

export type KnownQualityCharacteristic = (typeof KNOWN_QUALITY_CHARACTERISTICS)[number];

/** Segments of a requirement identity or product-goal identity. */
export const IDENTITY_SEGMENT_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/u;

const REQUIREMENT_IDENTITY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)+$/u;

const RequirementIdentitySchema = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(REQUIREMENT_IDENTITY_PATTERN, {
      title: "Requirement identity",
      message: "Expected two or more lowercase kebab segments joined by '/'",
    }),
  ),
);

const IdentifierSchema = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(IDENTITY_SEGMENT_PATTERN, {
      title: "Identifier",
      message: "Expected a lowercase kebab identifier",
    }),
  ),
);

/** A declared blind spot of one specification and the condition that retires it. */
const SpecificationLimitationSchema = Schema.Struct({
  /** What the specification's evidence cannot establish, in product language. */
  limitation: Schema.NonEmptyString,
  /** The observable condition under which this limitation is removed. */
  retirementCondition: Schema.NonEmptyString,
});

export type SpecificationLimitation = typeof SpecificationLimitationSchema.Type;

const StatedOrUnknownSchema = Schema.Union([
  Schema.Array(Schema.NonEmptyString),
  Schema.Literal("unknown"),
]);

export const SpecificationMetadataSchema = Schema.Struct({
  /**
   * Stable requirement identity: lowercase kebab path segments joined by `/`,
   * for example `cli/install/records-direct-intent`. Declared here and
   * independent of the file's path: moving or renaming the file preserves
   * the identity, and changing the identity is a requirements decision.
   */
  requirement: RequirementIdentitySchema,
  /** Product-language title, readable without the source. */
  title: Schema.NonEmptyString,
  /**
   * The normative statement: obligated subject, condition or trigger, and
   * the required or prohibited outcome, in product language. This sentence
   * is the obligation; native tests are its reportable scenarios.
   */
  statement: Schema.NonEmptyString,
  /** The review lens this specification is classified by. */
  class: Schema.Literals(SPECIFICATION_CLASSES),
  /**
   * The quality characteristic a `quality` specification measures, or the
   * human-factors quality a `human-factors` specification names. Required
   * for `quality`; optional otherwise.
   */
  characteristic: Schema.optionalKey(IdentifierSchema),
  /** The specification's primary role in the product contract. */
  role: Schema.Literals(SPECIFICATION_ROLES),
  /**
   * Registered product-goal identities this specification supports. Every
   * entry must exist, active, in the shared registry or the repository's
   * local registry.
   */
  goals: Schema.NonEmptyArray(IdentifierSchema),
  /** Observation boundary of the default execution. Defaults to `memory`. */
  boundary: Schema.optionalKey(Schema.Literals(EXECUTION_BOUNDARIES)),
  /**
   * Why this specification observes a boundary other than memory: the
   * evidence that boundary supplies which an in-memory run cannot. Required
   * whenever `boundary` is not `memory`.
   */
  boundaryRationale: Schema.optionalKey(Schema.NonEmptyString),
  /** Testing methods the specification actually uses. */
  methods: Schema.NonEmptyArray(IdentifierSchema),
  /** Default evidence-selection policy. Defaults to `per-change`. */
  selection: Schema.optionalKey(Schema.Literals(EXECUTION_SELECTIONS)),
  /**
   * Sources this obligation was derived from: predecessor requirement
   * identities, prior specification identities, tests that witnessed the
   * behavior, or surfaces that supplied its conditions. Empty when the
   * specification is an original source. This is a historical provenance
   * record: an entry need not resolve to a live identity or path.
   */
  derivedFrom: Schema.Array(Schema.NonEmptyString),
  /**
   * Identities this specification replaces as authority. A superseded
   * identity is retired in the same change that lands its successor and
   * must not remain present in the corpus.
   */
  supersedes: Schema.Array(Schema.NonEmptyString),
  /**
   * Conditions the obligation presumes and its evidence does not establish.
   * An empty list records that none were found after review; `"unknown"`
   * records that assumptions have not been assessed.
   */
  assumptions: StatedOrUnknownSchema,
  /**
   * Unresolved questions about the obligation's meaning, scope, or subject.
   * An empty list records that none remain; `"unknown"` records that the
   * specification has not been reviewed for open questions.
   */
  openQuestions: StatedOrUnknownSchema,
  /** Declared blind spots of this specification's evidence. */
  limitations: Schema.optionalKey(Schema.NonEmptyArray(SpecificationLimitationSchema)),
}).pipe(
  Schema.check(
    Schema.makeFilter((metadata: { readonly class: string; readonly characteristic?: string }) =>
      metadata.class === "quality" && metadata.characteristic === undefined
        ? "A quality specification must name the characteristic it measures"
        : undefined,
    ),
    Schema.makeFilter(
      (metadata: { readonly boundary?: string; readonly boundaryRationale?: string }) =>
        (metadata.boundary ?? "memory") !== "memory" && metadata.boundaryRationale === undefined
          ? "A specification observed outside memory must state the evidence that boundary supplies"
          : undefined,
    ),
    Schema.makeFilter((metadata: { readonly supersedes: readonly string[] }) =>
      metadata.supersedes.some(
        (entry) => metadata.supersedes.indexOf(entry) !== metadata.supersedes.lastIndexOf(entry),
      )
        ? "supersedes must not repeat an identity"
        : undefined,
    ),
  ),
);

export type SpecificationMetadata = typeof SpecificationMetadataSchema.Type;

/**
 * Declares one specification's metadata. Identity function: it exists to type
 * the literal and to give discovery a stable syntactic anchor.
 *
 * @example
 * ```ts
 * import { defineSpecification } from "@agentxm/specification-metadata"
 *
 * defineSpecification({
 *   requirement: "search/matches", title: "Search finds matching titles",
 *   statement: "Search shall return titles containing the query.",
 *   class: "functional", role: "experience", goals: ["discovery"],
 *   methods: ["example"], derivedFrom: [], supersedes: [], assumptions: [], openQuestions: []
 * })
 * ```
 */
export const defineSpecification = <const M extends SpecificationMetadata>(metadata: M): M =>
  metadata;

/** One registered product goal. */
const ProductGoalDefinitionSchema = Schema.Struct({
  /** One-sentence statement of the desired outcome this goal names. */
  outcome: Schema.NonEmptyString,
  /**
   * Retired goals stay registered so specifications referencing them are
   * flagged as retirement candidates instead of silently orphaned.
   */
  status: Schema.optionalKey(Schema.Literals(["active", "retired"])),
});

export type ProductGoalDefinition = typeof ProductGoalDefinitionSchema.Type;

export const ProductGoalRegistrySchema = Schema.Record(
  IdentifierSchema,
  ProductGoalDefinitionSchema,
);
export type ProductGoalRegistry = typeof ProductGoalRegistrySchema.Type;

/**
 * Declares a product-goal registry. Identity function with the same
 * literal-only discipline as `defineSpecification`.
 *
 * @example
 * ```ts
 * import { defineProductGoals } from "@agentxm/specification-metadata"
 *
 * defineProductGoals({ discovery: { outcome: "Readers can find relevant titles." } })
 * ```
 */
export const defineProductGoals = <const R extends ProductGoalRegistry>(registry: R): R => registry;

/**
 * Binds a boundary-specific execution (for example an end-to-end test file)
 * to the requirement identities it provides evidence for. The execution is
 * evidence, never a second authority: it must not state new requirements.
 */
export const ExecutionBindingSchema = Schema.Struct({
  /** Requirement identities this execution binds evidence to. */
  requirements: Schema.NonEmptyArray(RequirementIdentitySchema),
  /** Observation boundary of this execution. */
  boundary: Schema.Literals(EXECUTION_BOUNDARIES),
  /**
   * The boundary-specific reason this execution exists beyond the in-memory
   * evidence — required so boundary scenarios never silently duplicate
   * in-memory scenarios.
   */
  rationale: Schema.NonEmptyString,
});

export type ExecutionBinding = typeof ExecutionBindingSchema.Type;

/**
 * Declares a boundary-specific execution binding. Identity function.
 *
 * @example
 * ```ts
 * import { defineExecutionBinding } from "@agentxm/specification-metadata"
 *
 * defineExecutionBinding({
 *   requirements: ["search/matches"], boundary: "binary",
 *   rationale: "Observe the displayed titles in the installed command."
 * })
 * ```
 */
export const defineExecutionBinding = <const B extends ExecutionBinding>(binding: B): B => binding;

/**
 * One static verification gate whose result is bound to the owning
 * specification's requirement identity. Bound evidence supports the owning
 * specification; it never replaces it and never states a new requirement.
 */
const BoundEvidenceGateSchema = Schema.Struct({
  /** The static gate, named by the verification surface that runs it. */
  gate: Schema.NonEmptyString,
  /** What the gate verifies for this requirement, in product language. */
  verifies: Schema.NonEmptyString,
});

export type BoundEvidenceGate = typeof BoundEvidenceGateSchema.Type;

export const BoundEvidenceSchema = Schema.NonEmptyArray(BoundEvidenceGateSchema);
type BoundEvidence = typeof BoundEvidenceSchema.Type;

/**
 * Declares the static gates bound to a specification as evidence. Exported
 * as `boundEvidence` beside the `specification` constant. Identity function.
 *
 * @example
 * ```ts
 * import { defineBoundEvidence } from "@agentxm/specification-metadata"
 *
 * defineBoundEvidence([{ gate: "typecheck", verifies: "The consumer compiles." }])
 * ```
 */
export const defineBoundEvidence = <const E extends BoundEvidence>(evidence: E): E => evidence;
