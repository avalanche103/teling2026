import { isLikelyLifestylePersonImage } from "../lib/concept/exfo-com-images";

const files = [
  "920000-00278_1.webp",
  "920000-00278_3.webp",
  "920000-00279_1.webp",
  "920000-00279_3.webp",
  "920000-00284_1.webp",
];

for (const f of files) {
  const p = `public/images/${f}`;
  console.log(f, await isLikelyLifestylePersonImage(p));
}
