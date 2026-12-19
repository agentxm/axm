/**
 * Per-file purpose labelling for every owner project's test target.
 *
 * Each executing file is labelled by what it is — `specification`, `e2e`,
 * or `test` — from its filename, and the label travels with every test into
 * the execution receipt so a specification that ran without this setup never
 * counts as specification evidence. A specification file must export a valid
 * `specification` constant; it is decoded here so invalid metadata fails the
 * file. Spec files stay plain Vitest / @effect/vitest suites; nothing here
 * controls how they are authored.
 */
import { beforeEach } from "vitest";

import { classifyTestPurpose } from "./test-purpose.js";

// The contract is loaded lazily (below), so its types are named through the
// module type rather than a static import.
type SpecificationContract = typeof import("@agentxm/specification-metadata");
type SpecificationMetadata = SpecificationContract["SpecificationMetadataSchema"]["Type"];

const readSpecificationMetadata = async (
  filepath: string,
  moduleExports: unknown,
): Promise<SpecificationMetadata> => {
  if (typeof moduleExports !== "object" || moduleExports === null) {
    throw new Error(`Specification module did not load as an object: ${filepath}`);
  }
  if (!("specification" in moduleExports)) {
    throw new Error(
      `Specification file must export a \`specification\` constant built with defineSpecification: ${filepath}`,
    );
  }
  // Every project that owns a specification already builds the contract
  // (each file imports defineSpecification from it), so its built surface
  // exists whenever a specification runs; a suite without specifications
  // never loads it.
  const { decodeSpecificationMetadata } = await import("@agentxm/specification-metadata");
  const decoded = decodeSpecificationMetadata(moduleExports.specification);
  if (!decoded.ok) {
    throw new Error(
      `Specification metadata does not satisfy the shared contract: ${filepath}\n${decoded.issues.join("\n")}`,
    );
  }
  return decoded.value;
};

beforeEach(async (context) => {
  const filepath = context.task.file.filepath;
  const purpose = classifyTestPurpose(filepath);
  Object.assign(context.task.meta, { purpose });
  if (purpose !== "specification") return;

  const moduleExports: unknown = await import(filepath);
  await readSpecificationMetadata(filepath, moduleExports);
});
