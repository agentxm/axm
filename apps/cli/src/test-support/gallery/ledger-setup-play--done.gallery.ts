import { initResultDoc } from "../../root/init/view.js";
import { initializedOutcome, setupNext } from "./samples/setup-records.js";
import { galleryModule } from "./fixture.js";
export default galleryModule({
  name: "ledger-setup-play--done",
  doc: initResultDoc(initializedOutcome, {
    settingsExist: false,
    verbosity: "normal",
    suggestions: setupNext,
    displayDirectory: (directory) => directory,
  }),
});
