import { rebuildSectionPopularImagesSnapshot } from "../lib/data";
import { loadSectionPopularImagesSnapshot } from "../lib/section-popular-images";

const result = rebuildSectionPopularImagesSnapshot();
const snap = loadSectionPopularImagesSnapshot();
console.log(
  JSON.stringify(
    {
      result,
      modular: snap?.bySectionId["684"] ?? null,
      spares: snap?.bySectionId["685"] ?? null,
    },
    null,
    2,
  ),
);
