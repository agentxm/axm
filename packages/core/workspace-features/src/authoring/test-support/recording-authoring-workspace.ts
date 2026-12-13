import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { layerRecordingFileSystem } from "@agentxm/test-support";
import { authoringWorkspaceEnvironment, type AuthoringWorkspace } from "./authoring-workspace.js";

/** Count manager and use-case reads through the same filesystem, including injected host behavior. */
export const recordingAuthoringWorkspaceLayer = (
  workspace: AuthoringWorkspace,
  fileSystem = NodeFileSystem.layer,
) => authoringWorkspaceEnvironment(workspace, layerRecordingFileSystem(fileSystem)).layer;
