import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Layer from "effect/Layer";
import { PackageContentAdapters, npmPackageContent } from "@agentxm/workspace-kernel/sources";

/** Production package registration for tests that inspect disposable npm installations. */
export const npmPackageHost = Layer.merge(
  NodeServices.layer,
  Layer.succeed(PackageContentAdapters, [npmPackageContent]),
);
