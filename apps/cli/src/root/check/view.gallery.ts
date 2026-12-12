import { galleryModule } from "../../test-support/gallery/fixture.js";
import {
  attentionCheckSample,
  satisfiedCheckSample,
} from "../../test-support/gallery/samples/inspection-samples.js";
import { localCheckDoc } from "./view.js";

/** Default verdicts and the expanded evidence for the same selection. */
export default galleryModule(
  { name: "ref-check--satisfied", doc: localCheckDoc(satisfiedCheckSample) },
  { name: "ref-check--attention", doc: localCheckDoc(attentionCheckSample) },
  { name: "ref-check--verbose", doc: localCheckDoc(satisfiedCheckSample, true) },
);
