import { operationDoc } from "../../operation-view.js";
import { syncNoOp, updateNoOp } from "./samples/sync-records.js";
import { galleryModule } from "./fixture.js";

export default galleryModule(
  {
    name: "ref-sync--nothing-to-do",
    doc: operationDoc(syncNoOp, { verbosity: "normal" }),
    snapshotWidths: [80],
  },
  {
    name: "ref-update--nothing-to-do",
    doc: operationDoc(updateNoOp, { verbosity: "normal" }),
    snapshotWidths: [80],
  },
);
