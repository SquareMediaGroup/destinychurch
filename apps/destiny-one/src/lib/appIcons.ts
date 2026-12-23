// The app icons a member can choose from (Profile → App icon). Pure data, no
// React Native, so the unit tests can check it against app.json and the image
// files. How to add one: scripts/make-app-icons.mjs.

export interface AppIcon {
  /** The native icon's name, as in app.json. Null is the original. Never rename one: phones using it would lose their icon. */
  name: string | null;
  /** The file name in assets/app-icons, and the key in src/theme/appIconFiles.ts. */
  key: string;
  label: string;
}

const icon = (label: string): AppIcon => ({ name: label, key: label.toLowerCase(), label });

export const APP_ICONS: AppIcon[] = [
  { name: null, key: "original", label: "Original" },
  icon("Fluffy"),
  icon("Stitched"),
  icon("Glitter"),
  icon("Knitted"),
  icon("Daisies"),
  icon("Sequins"),
  icon("Sprinkles"),
  icon("Wood"),
  icon("Mosaic"),
  icon("Bricks"),
  icon("Autumn"),
  icon("Beads"),
];

/** The icon with this native name. One we no longer ship counts as the original. */
export function appIcon(name: string | null): AppIcon {
  return APP_ICONS.find((i) => i.name === name) ?? APP_ICONS[0];
}
