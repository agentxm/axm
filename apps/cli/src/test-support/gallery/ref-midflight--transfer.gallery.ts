import { progressActivity } from "../../screen/progress-view.js";
import { initialProgress, reduceProgress } from "../../screen/progress.js";
import { galleryModule } from "./fixture.js";
import { timedRecordings } from "./samples/timed-operations.js";

// Three checkpoints in the synthetic transfer. The observer's clock and
// actual write order are exercised by the activity specification.
const at = (ms: number) =>
  timedRecordings["stalled-work"]
    .filter((event) => event.atMs <= ms)
    .reduce(reduceProgress, initialProgress);

export default galleryModule({
  name: "ref-midflight--transfer",
  doc: [
    ...progressActivity(at(1500), 1500),
    ...progressActivity(at(4500), 4500, undefined, "unchanged"),
    ...progressActivity(at(16_200), 16_200, undefined, "resumed"),
  ],
});
