import { operationDoc } from "../../operation-view.js";
import { verboseUpdate } from "./samples/sync-records.js";
import { galleryModule } from "./fixture.js";

/** Compare a delivery exception with the outcomes for every agent. */
export default galleryModule(
  {
    name: "ref-sync--verbose-children",
    doc: operationDoc(verboseUpdate, { verbosity: "verbose" }),
  },
  {
    name: "ref-sync--limited-delivery",
    doc: operationDoc(verboseUpdate, { verbosity: "normal" }),
  },
  {
    name: "ref-sync--limited-delivery-quiet",
    doc: operationDoc(verboseUpdate, { verbosity: "quiet" }),
  },
);
