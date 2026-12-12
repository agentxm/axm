const orderedManifest = (value, conditions = false) => {
  if (Array.isArray(value)) return value.map((child) => orderedManifest(child, conditions));
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    if (!conditions) entries.sort(([left], [right]) => left.localeCompare(right, "en"));
    return Object.fromEntries(
      entries
        .filter(([key]) => !conditions || key !== "axm-source")
        .map(([key, child]) => [
          key,
          orderedManifest(child, conditions || key === "exports" || key === "imports"),
        ]),
    );
  }
  return value;
};

module.exports = {
  hooks: {
    // pnpm has resolved dependency references here. Normalize unordered metadata
    // while preserving conditional-export precedence and omitting workspace-only
    // source conditions whose targets do not ship in the compiled package.
    beforePacking: (manifest) => {
      // The cohort packer embeds these packages under dist/node_modules.
      // Omit them from the intermediate CLI manifest before pnpm validates it.
      if (manifest.name === "axm.sh" && manifest.dependencies) {
        for (const name of process.env.AXM_PACK_EMBEDDED_DEPENDENCIES?.split(",") ?? []) {
          delete manifest.dependencies[name];
        }
      }
      return orderedManifest(manifest);
    },
  },
};
