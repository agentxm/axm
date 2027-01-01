import { expect, it } from "vitest";

import {
  WORKSPACE_PROTECTED_STATE,
  makeMemoryFileSystem,
  snapshotProtectedState,
} from "./index.js";

it("protects workspace intent, missing lockfiles, retained packages and agent output", () => {
  const { files } = makeMemoryFileSystem();
  files.makeDirectory("/tmp/world/.cursor");
  files.makeDirectory("/tmp/world/agent_extensions");
  files.writeFile("/tmp/world/axm.json", "{}\n");
  files.writeFile("/tmp/world/.cursor/settings.json", "{}\n");
  files.writeFile("/tmp/world/agent_extensions/payload", "A");

  const before = snapshotProtectedState("/tmp/world", undefined, files);
  expect(Object.keys(before)).toEqual(WORKSPACE_PROTECTED_STATE);
  expect(before["axm.json"]).toEqual({ ".": "file:e30K" });
  expect(before["agent_extensions"]).toEqual({ payload: "file:QQ==" });
  expect(before["axm.lock"]).toEqual({});
  expect(before[".cursor"]).toEqual({ "settings.json": "file:e30K" });

  files.writeFile("/tmp/world/axm.lock", "");
  files.writeFile("/tmp/world/agent_extensions/payload", "B");
  const after = snapshotProtectedState("/tmp/world", undefined, files);
  expect(after).toEqual({
    ...before,
    "axm.lock": { ".": "file:" },
    agent_extensions: { payload: "file:Qg==" },
  });
});
