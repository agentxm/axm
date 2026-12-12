import { setupResultDoc } from "../../root/setup/view.js";
import { initializedOutcome, setupNext } from "./samples/setup-records.js";
import { galleryModule } from "./fixture.js";
export default galleryModule({
  name: "ledger-setup-play--done",
  doc: setupResultDoc(initializedOutcome, {
    verbosity: "normal",
    suggestions: setupNext,
    displayDirectory: (directory) => directory,
  }),
});
