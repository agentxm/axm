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

const AssessedExtensionListItemSchema = Schema.Struct({
  ...ExtensionListItemSchema.fields,
  assessment: ExtensionAssessmentSchema,
});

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
  /** Which extensions the answer keeps; lifecycle is the union of deprecated and archived. */
  readonly filter: ExtensionListFilter;
}

/**
 * An update is available when the assessment found a newer matching release
 * (`available`) or a moved source revision (`changed`).
 */
const matchesFilter = (assessment: ExtensionAssessment, filter: ExtensionListFilter): boolean => {
  if (assessment.state === "unknown") return true;
  switch (filter) {
    case "all":
      return true;
    case "outdated":
      return assessment.state === "available" || assessment.state === "changed";
    case "deprecated":
      return assessment.deprecation !== undefined;
    case "archived":
      return assessment.archival !== undefined;
    case "lifecycle":
      return assessment.deprecation !== undefined || assessment.archival !== undefined;
  }
};

/** An installed extension counts as checked once its assessment reached a verdict. */
const checkedStates: ReadonlyArray<ExtensionAssessment["state"]> = [
  "current",
  "available",
  "changed",
  "active",
  "deprecated",
  "archived",
];

const coverageFor = (items: ReadonlyArray<{ readonly assessment: ExtensionAssessment }>) => ({
  eligible: items.filter(
    (item) => checkedStates.includes(item.assessment.state) || item.assessment.state === "unknown",
  ).length,
  checked: items.filter((item) => checkedStates.includes(item.assessment.state)).length,
  unknown: items.filter((item) => item.assessment.state === "unknown").length,
  notApplicable: items.filter((item) => item.assessment.state === "not-applicable").length,
});

interface ListExtensionsResult {
  readonly document: ExtensionListDocument;
  /** The kept items with their full assessments, for rendering. */
  readonly items: ExtensionListDocument["items"];
}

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
    const raw = yield* (yield* WorkspaceRecords).getInventory({ types: request.types ?? [] });
    const entries = yield* inventoryEntries(raw);
    const assessed =
      request.filter === "all"
        ? entries.map((entry) => ({ ...entry, assessment: { state: "not-checked" } as const }))
        : yield* Effect.scoped(assessExtensionListItems(entries, request.filter));
    const selected = assessed.filter(({ assessment }) => matchesFilter(assessment, request.filter));
    const core = yield* projectInventoryDocument(raw, selected, request.filter);
    const items: ExtensionListDocument["items"] = zipWith(
      core.items,
      selected,
      (item, { assessment }) => ({ ...item, assessment }),
    );
    return {
      document: {
        ...core,
        items,
        ...(request.filter === "all" ? {} : { coverage: coverageFor(assessed) }),
      },
      items,
    } satisfies ListExtensionsResult;
  }, workspaceQuery),
};
