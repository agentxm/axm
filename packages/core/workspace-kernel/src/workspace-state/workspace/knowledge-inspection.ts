import {
  describeKnowledgePackage,
  inspectKnowledgeBundle,
} from "@agentxm/extension-content/knowledge";
import {
  KNOWLEDGE_SOURCE_DIR,
  type KnowledgeManifest,
} from "@agentxm/extension-model/unstable/knowledge/manifest-schema";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import { makeWorkspaceObservation } from "../../operations/index.js";
import { freezeWorkspaceValue } from "../desired/freeze-value.js";

import { observeWorkspaceExtensionManifest } from "./extension-manifest.js";
type BodyRead = ReturnType<typeof inspectKnowledgeBundle>;
const observeBody = makeWorkspaceObservation<Effect.Success<BodyRead>, Effect.Error<BodyRead>>();

/** Read a package's durable manifest or use its already decoded identity. Share the body independently. */
export const inspectWorkspaceKnowledgePackage = Effect.fnUntraced(function* (
  root: string,
  options?: {
    readonly manifest?: KnowledgeManifest | undefined;
  },
) {
  const path = yield* Path.Path;
  const sourceRoot = path.join(root, KNOWLEDGE_SOURCE_DIR);
  const manifest =
    options?.manifest ?? (yield* observeWorkspaceExtensionManifest(root, "knowledge")).manifest;
  const body = yield* observeBody(
    sourceRoot,
    inspectKnowledgeBundle(sourceRoot).pipe(Effect.map(freezeWorkspaceValue)),
  );
  return describeKnowledgePackage(sourceRoot, manifest, body);
});
