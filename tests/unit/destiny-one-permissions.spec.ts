import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

/**
 * Several Expo plugins write the same permission text, and one set to `false`
 * deletes what another wrote. That once left the app with no camera text, and
 * iPhones close an app that opens the camera without it. So every plugin that
 * can set the camera or microphone text must give the same, real one.
 */

const { plugins } = (JSON.parse(readFileSync("apps/destiny-one/app.json", "utf8")) as { expo: { plugins: (string | [string, Record<string, unknown>])[] } }).expo;
const options = (name: string) => {
  const entry = plugins.find((p) => Array.isArray(p) && p[0] === name);
  return (Array.isArray(entry) ? entry[1] : {}) as Record<string, unknown>;
};

for (const [permission, names] of [
  ["cameraPermission", ["expo-image-picker", "expo-camera"]],
  ["microphonePermission", ["expo-image-picker", "expo-camera", "expo-audio"]],
] as const) {
  test(`every plugin gives the same ${permission} text`, () => {
    const texts = names.map((n) => options(n)[permission]);
    for (const text of texts) expect(text).toEqual(expect.stringContaining("Destiny One uses the"));
    expect(new Set(texts).size).toBe(1);
  });
}
