import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { APP_ICONS, appIcon } from "../../apps/destiny-one/src/lib/appIcons";

/**
 * An app icon lives in four places: the list the screen shows, app.json (which
 * builds it into the app), the image files, and the screen's previews. If they
 * disagree, picking the icon fails on the phone, so this holds them together.
 */

const APP = path.resolve(__dirname, "../../apps/destiny-one");
const chosen = APP_ICONS.filter((i) => i.name !== null);

interface PluginIcon {
  name: string;
  ios: string;
  android: { foregroundImage: string; monochromeImage: string };
}
const config = JSON.parse(readFileSync(path.join(APP, "app.json"), "utf8"));
const plugin = config.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === "expo-alternate-app-icons") as [string, PluginIcon[]];

/** Width, height and colour type from a PNG's header. */
function png(file: string) {
  const b = readFileSync(path.join(APP, file));
  expect(b.subarray(1, 4).toString()).toBe("PNG");
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), hasAlpha: [4, 6].includes(b[25]) || b.includes("tRNS") };
}

test("the original comes first, and an unknown icon counts as it", () => {
  expect(APP_ICONS[0].name).toBeNull();
  expect(appIcon(null).key).toBe("original");
  expect(appIcon("Retired").key).toBe("original");
  expect(appIcon("Fluffy").key).toBe("fluffy");
});

test("every choice is built into the app, and nothing else is", () => {
  expect(plugin[1].map((i) => i.name)).toEqual(chosen.map((i) => i.name));
  expect(new Set(APP_ICONS.map((i) => i.key)).size).toBe(APP_ICONS.length);
});

test("names survive the plugin's own renaming", () => {
  // It turns them into Android resource and class names, and "Default" is taken.
  for (const i of chosen) {
    expect(i.name).toMatch(/^[A-Z][a-z]+$/);
    expect(i.name).not.toBe("Default");
  }
});

test("each icon has its files, the right size and opaque", () => {
  for (const i of plugin[1]) {
    expect(png(i.ios), i.name).toEqual({ width: 1024, height: 1024, hasAlpha: false });
    expect(png(i.android.foregroundImage), i.name).toEqual({ width: 432, height: 432, hasAlpha: false });
    expect(existsSync(path.join(APP, i.android.monochromeImage))).toBe(true);
  }
  const sources = readdirSync(path.join(APP, "assets/app-icons/source")).sort();
  expect(sources).toEqual(chosen.map((i) => `${i.key}.svg`).sort());
});

test("each choice has a preview on the screen", () => {
  const files = readFileSync(path.join(APP, "src/theme/appIconFiles.ts"), "utf8");
  for (const i of APP_ICONS) {
    expect(files).toContain(`${i.key}: require("../../assets/app-icons/preview/${i.key}.jpg")`);
    expect(existsSync(path.join(APP, `assets/app-icons/preview/${i.key}.jpg`))).toBe(true);
  }
});
