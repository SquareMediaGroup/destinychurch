import { test, expect } from "@playwright/test";
import { isRealKeyboard, keyboardCover } from "../../apps/destiny-one/src/lib/keyboardCover";

/**
 * How much room Destiny One leaves for the iPhone keyboard. The frames are
 * what iOS 27.3 sent on an iPhone Duo.
 */

test("an open keyboard covers its own height, and nothing once it's down", () => {
  expect(keyboardCover({ screenY: 405, height: 264 }, 669)).toBe(264);
  expect(keyboardCover({ screenY: 669, height: 264 }, 669)).toBe(0);
});

test("folding or unfolding announces a keyboard that isn't there", () => {
  const unfolded = { screenY: 466, height: 0 }; // would be 203 of a 669 high window
  expect(isRealKeyboard(unfolded)).toBe(false);
  expect(keyboardCover(unfolded, 669)).toBe(0);
  expect(keyboardCover({ screenY: 951, height: 0 }, 678)).toBe(0);
});

test("Prefer Cross-Fade Transitions reports the top as 0", () => {
  expect(keyboardCover({ screenY: 0, height: 264 }, 669)).toBe(264);
});

test("no keyboard yet", () => {
  expect(isRealKeyboard(undefined)).toBe(false);
});
