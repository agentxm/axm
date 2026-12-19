// Tier 1
import { npmDetector, npmReader } from "./npm.js";
import { golangDetector, golangReader } from "./golang.js";
import { pypiDetector, pypiReader } from "./pypi.js";

// Tier 2
import { cargoDetector, cargoReader } from "./cargo.js";
import { gemDetector, gemReader } from "./gem.js";
import { mavenDetector, mavenReader } from "./maven.js";
import { nugetDetector, nugetReader } from "./nuget.js";

// Tier 3
import { composerDetector, composerReader } from "./composer.js";
import { swiftDetector, swiftReader } from "./swift.js";
import { hexDetector, hexReader } from "./hex.js";
import { pubDetector, pubReader } from "./pub.js";
import { dockerDetector, dockerReader } from "./docker.js";
import { cocoapodsDetector, cocoapodsReader } from "./cocoapods.js";
import { condaDetector, condaReader } from "./conda.js";

import type { PackageDetector, PackageReader } from "./types.js";

/**
 * All registered package detectors.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const packageDetectors: ReadonlyArray<PackageDetector> = [
  // Tier 1
  npmDetector,
  golangDetector,
  pypiDetector,
  // Tier 2
  cargoDetector,
  gemDetector,
  mavenDetector,
  nugetDetector,
  // Tier 3
  composerDetector,
  swiftDetector,
  hexDetector,
  pubDetector,
  dockerDetector,
  cocoapodsDetector,
  condaDetector,
];

/**
 * All registered package readers.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const packageReaders: ReadonlyArray<PackageReader> = [
  // Tier 1
  npmReader,
  golangReader,
  pypiReader,
  // Tier 2
  cargoReader,
  gemReader,
  mavenReader,
  nugetReader,
  // Tier 3
  composerReader,
  swiftReader,
  hexReader,
  pubReader,
  dockerReader,
  cocoapodsReader,
  condaReader,
];
