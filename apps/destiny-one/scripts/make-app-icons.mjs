// Generates the app icons members can choose from (Profile → App icon) from
// the SVGs in assets/app-icons/source.
//
//   node scripts/make-app-icons.mjs
//
// For each <name>.svg (1024 square, full bleed, the mark where the main icon
// has it) it writes:
//   ios/<name>.png      1024, opaque. iOS rounds the corners.
//   android/<name>.png  432, an adaptive icon layer (see below).
//   preview/<name>.jpg  what the App icon screen shows.
//
// Adding an icon: drop in the SVG, run this, then add it to app.json (the
// expo-alternate-app-icons plugin), src/lib/appIcons.ts and
// src/theme/appIconFiles.ts. tests/unit/destiny-one-app-icons.spec.ts fails
// until all of them agree.
//
// sharp comes from the website's dependencies (repo root node_modules).

import { mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(here, "../assets");
const ICONS = path.join(ASSETS, "app-icons");
const SOURCE = path.join(ICONS, "source");

// Android shows only the middle 72 of an adaptive icon's 108 units, and may
// crop that to a circle. The mark is 785 of 1024 wide in the SVGs; shrinking
// the art brings it to the 560 the main Android icon uses (make-icons.mjs).
// The texture is mirrored outwards to fill the rest of the layer.
const LAYER = 432;
const ART = Math.round((LAYER * 560) / 785);
const EDGE = Math.floor((LAYER - ART) / 2);

for (const dir of ["ios", "android", "preview"]) await mkdir(path.join(ICONS, dir), { recursive: true });

/** The original icon, for the screen's first choice. */
const preview = (input, name) => sharp(input).resize(360, 360).flatten({ background: "#FFFFFF" }).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(ICONS, "preview", `${name}.jpg`));
await preview(path.join(ASSETS, "icon.png"), "original");

const names = (await readdir(SOURCE)).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4));
for (const name of names) {
  const full = await sharp(path.join(SOURCE, `${name}.svg`), { unlimited: true }).resize(1024, 1024).flatten({ background: "#FFFFFF" }).removeAlpha().png().toBuffer();
  // 256 colours, dithered: a third of the size, and no visible difference in these textures.
  await sharp(full).png({ palette: true, quality: 100, effort: 10 }).toFile(path.join(ICONS, "ios", `${name}.png`));
  await sharp(full)
    .resize(ART, ART)
    .extend({ top: EDGE, left: EDGE, bottom: LAYER - ART - EDGE, right: LAYER - ART - EDGE, extendWith: "mirror" })
    .png({ palette: true, quality: 100, effort: 10 })
    .toFile(path.join(ICONS, "android", `${name}.png`));
  await preview(full, name);
}

console.log("✓", names.length, "icons written to", ICONS);
