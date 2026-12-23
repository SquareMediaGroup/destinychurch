// The picture of each app icon, for the App icon screen. Kept apart from
// src/lib/appIcons.ts so that file stays free of React Native.

import type { ImageSourcePropType } from "react-native";

const FILES: Record<string, ImageSourcePropType> = {
  original: require("../../assets/app-icons/preview/original.jpg"),
  fluffy: require("../../assets/app-icons/preview/fluffy.jpg"),
  stitched: require("../../assets/app-icons/preview/stitched.jpg"),
  glitter: require("../../assets/app-icons/preview/glitter.jpg"),
  knitted: require("../../assets/app-icons/preview/knitted.jpg"),
  daisies: require("../../assets/app-icons/preview/daisies.jpg"),
  sequins: require("../../assets/app-icons/preview/sequins.jpg"),
  sprinkles: require("../../assets/app-icons/preview/sprinkles.jpg"),
  wood: require("../../assets/app-icons/preview/wood.jpg"),
  mosaic: require("../../assets/app-icons/preview/mosaic.jpg"),
  bricks: require("../../assets/app-icons/preview/bricks.jpg"),
  autumn: require("../../assets/app-icons/preview/autumn.jpg"),
  beads: require("../../assets/app-icons/preview/beads.jpg"),
};

export const appIconFile = (key: string): ImageSourcePropType => FILES[key];
