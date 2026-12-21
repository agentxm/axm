import { describe, expect, it } from "@effect/vitest";

import {
  extensionSourceFamilies,
  extensionTypes,
  extensionTypesInstallableFrom,
  isInstallableFrom,
} from "./common.js";

describe("Installability by source family", () => {
  it.each(extensionSourceFamilies)("decides the supported extension types for %s", (family) => {
    const expected = extensionTypes;
    expect(extensionTypesInstallableFrom(family)).toEqual(expected);
    for (const type of extensionTypes) {
      expect(isInstallableFrom(type, family)).toBe(expected.includes(type));
    }
  });
});
