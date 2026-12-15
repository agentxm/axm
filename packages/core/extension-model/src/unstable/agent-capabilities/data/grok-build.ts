import type { CatalogReview, NativeReadLocation } from "../schema.js";

/** Both local surfaces were reviewed together. Execution evidence belongs to each AXM integration. */
export const grokBuildReview = (review: Omit<CatalogReview, "reviewedAt">) => ({
  sources: review.sources,
  review: { reviewedAt: "2026-12-15", ...review },
});

type Reader = Pick<NativeReadLocation, "scope" | "path" | "shape"> &
  Partial<Pick<NativeReadLocation, "role" | "status" | "configRootRelativePath">> & {
    readonly condition?: string;
  };

/** Compatibility imports and extra locations are readers unless explicitly selected for writing. */
export const reader = <Shape extends NativeReadLocation["shape"]>({
  scope,
  condition,
  ...location
}: Reader & { readonly shape: Shape }) => ({
  scope,
  root: scope === "project" ? ("project" as const) : ("home" as const),
  role: "additional" as const,
  status: "canonical" as const,
  applicability:
    condition === undefined
      ? { kind: "always" as const }
      : { kind: "conditional" as const, condition },
  provenance: { kind: "capability-sources" as const },
  ...location,
});

export const compatibilityDirectories = (path: string, condition?: string) =>
  (["project", "user"] as const).map((scope) =>
    reader({
      scope,
      path,
      shape: "directory",
      status: "compat",
      ...(condition === undefined ? {} : { condition }),
    }),
  );

export const projectProjection = {
  status: "supported",
  writer: null,
  verification: {
    verifiedAt: "2026-12-15",
    boundary: "configuration",
    evidence: ["specification:workspace/sync/preserves-grok-build-targets"],
    limitations: ["Checks project files and ownership only. Vendor execution remains unverified."],
  },
} as const;
