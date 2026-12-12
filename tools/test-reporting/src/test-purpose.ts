/**
 * Test-file purpose, read from the filename suffix.
 *
 * Purpose is a property of one file, never of a suite: an owner project's
 * `test` target runs executable specifications and ordinary tests side by
 * side, and reporting labels each file by what it is.
 */

export const TEST_PURPOSES = ["specification", "e2e", "test"] as const;
export type TestPurpose = (typeof TEST_PURPOSES)[number];

/**
 * Narrow metadata to a recognized test purpose. Unknown and unlabelled values return false.
 *
 * @example
 * ```ts
 * import { isTestPurpose } from "@agentxm/test-reporting/test-purpose";
 * const purposes = ["specification", "other"].filter(isTestPurpose);
 * ```
 */
export const isTestPurpose = (value: unknown): value is TestPurpose =>
  TEST_PURPOSES.some((purpose) => purpose === value);

/**
 * Classify a file by its suffix. Paths without a specification or end-to-end suffix are
 * ordinary tests.
 *
 * @example
 * ```ts
 * import { classifyTestPurpose } from "@agentxm/test-reporting/test-purpose";
 * classifyTestPurpose("install.windows.e2e.test.ts"); // "e2e"
 * ```
 */
export const classifyTestPurpose = (filePath: string): TestPurpose => {
  if (filePath.endsWith(".spec.ts")) return "specification";
  if (filePath.endsWith(".e2e.test.ts")) return "e2e";
  return "test";
};
