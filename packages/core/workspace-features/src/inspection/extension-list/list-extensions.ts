import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
/**
 * The cross-type extension inventory behind `axm list`.
 *
 * One request names the filter — the whole inventory, only what has an update,
 * or a Registry lifecycle selection — and the answer is a typed document:
 * the matching items, how many of the installed extensions could actually be
 * assessed, and separate archival and deprecation details for a lifecycle view.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Tuple from "effect/Tuple";

import { zipWith } from "effect/Array";
import {
  inventoryEntries,
  projectInventoryDocument,
  ExtensionListItemSchema,
  ExtensionInventoryDocumentFields,
} from "../inventory-document.js";
import { WorkspaceRecords } from "@agentxm/workspace-kernel/workspace-state";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";

import {
  assessExtensionListItems,
  ExtensionAssessmentSchema,
  type ExtensionListFilter,
  type ExtensionAssessment,
} from "./assessment.js";

const AssessedExtensionListItemSchema = ExtensionListItemSchema.mapMembers(
  Tuple.map(Schema.fieldsAssign({ assessment: ExtensionAssessmentSchema })),
);

/** Applicable subjects partition into checked and unknown; all others are not applicable. */
const CoverageSchema = Schema.Struct({
  eligible: Schema.Number,
  checked: Schema.Number,
  unknown: Schema.Number,
  notApplicable: Schema.Number,
});

export const ExtensionListDocumentSchema = Schema.Struct({
  ...ExtensionInventoryDocumentFields,
  items: Schema.Array(AssessedExtensionListItemSchema),
  coverage: Schema.optional(CoverageSchema),
});
export type ExtensionListDocument = typeof ExtensionListDocumentSchema.Type;

export interface ListExtensionsRequest {
  /** Restrict the inventory to these extension types, combined as a union. */
  readonly types?: ReadonlyArray<InstallableExtensionType>;
  /** Keep entries configured for or observed by any selected agent before assessment. */
  readonly agents?: ReadonlyArray<string>;
  /** Which extensions the answer keeps; lifecycle is the union of deprecated and archived. */
  readonly filter: ExtensionListFilter;
}

/**
 * A held release still establishes that the installation is behind.
 * It carries its own state and eligibility time, distinct from an update
 * the configured policy permits now.
 */
const matchesFilter = (assessment: ExtensionAssessment, filter: ExtensionListFilter): boolean => {
  if (assessment.state === "unknown") return true;
  switch (filter) {
    case "all":
      return true;
    case "outdated":
      return (
        assessment.state === "available" ||
        assessment.state === "held" ||
        assessment.state === "changed"
      );
    case "deprecated":
      return "deprecation" in assessment;
    case "archived":
      return "archival" in assessment;
    case "lifecycle":
      return "deprecation" in assessment || "archival" in assessment;
  }
};

/** Count each logical subject exactly once, before filtering the visible rows. */
const coverageFor = (items: ReadonlyArray<{ readonly assessment: ExtensionAssessment }>) => {
  let checked = 0;
  let unknown = 0;
  let notApplicable = 0;
  for (const { assessment } of items) {
    switch (assessment.state) {
      case "not-checked":
        break;
      case "unknown":
        unknown++;
        break;
      case "not-applicable":
        notApplicable++;
        break;
      default:
        checked++;
    }
  }
  return { eligible: checked + unknown, checked, unknown, notApplicable };
};

/**
 * Read the local inventory in one workspace view. Only a filter other than `all` requests
 * source assessments. Read failures fail the query. Unavailable assessments appear as
 * unknown coverage.
 *
 * @example
 * ```ts
 * import { ListExtensions } from "@agentxm/workspace-features/inspection"
 * const inventory = ListExtensions.query({ filter: "all" })
 * ```
 */
export const ListExtensions = {
  query: Effect.fn("ListExtensions.query")(function* (request: ListExtensionsRequest) {
    const raw = yield* (yield* WorkspaceRecords).getInventory({
      types: request.types ?? [],
      agents: request.agents ?? [],
    });
    const entries = yield* inventoryEntries(raw);
    const assessed =
      request.filter === "all"
        ? entries.map((entry) => ({ ...entry, assessment: { state: "not-checked" } as const }))
        : yield* assessExtensionListItems(entries, request.filter);
    const selected = assessed.filter(({ assessment }) => matchesFilter(assessment, request.filter));
    const core = yield* projectInventoryDocument(raw, selected, request.filter);
    const items: ExtensionListDocument["items"] = zipWith(
      core.items,
      selected,
      (item, { assessment }) => ({ ...item, assessment }),
    );
    const document: ExtensionListDocument = {
      ...core,
      items,
      ...(request.filter === "all" ? {} : { coverage: coverageFor(assessed) }),
    };
    return document;
  }, workspaceQuery),
};
