import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { SHEET_SCREENS, pageUnder, sitsOnPages } from "../../apps/destiny-one/src/lib/sheetScreens";

const layout = readFileSync("apps/destiny-one/src/app/_layout.tsx", "utf8");

test.describe("Destiny One: the shared buttons along the top", () => {
  test("every screen the app presents is known, so its own Back is drawn", () => {
    const presented = layout
      .split("<Stack.Screen")
      .slice(1)
      .filter((s) => /presentation: "(?!card)|sheetOptions\(/.test(s.split("/>")[0]))
      .map((s) => /name="([^"]+)"/.exec(s)?.[1]);
    expect(presented.length).toBeGreaterThan(20);
    expect([...SHEET_SCREENS].sort()).toEqual([...new Set(presented)].sort());
  });

  test("they belong to the page on top, or the one under the first sheet", () => {
    const routes = ["(tabs)", "notes/index", "player", "passage"].map((name) => ({ key: name, name }));
    expect(pageUnder(routes, 1)?.name).toBe("notes/index");
    expect(pageUnder(routes, 2)?.name).toBe("notes/index");
    // Pushed over a sheet: still in the sheet's layer.
    expect(pageUnder(routes, 3)?.name).toBe("notes/index");
    expect(pageUnder([{ key: "v", name: "verse" }], 0)).toBeNull();
  });

  test("a page can use them unless there's a sheet under it, even before the stack lists it", () => {
    const [tabs, notes, player, passage] = ["(tabs)", "notes/index", "player", "passage"].map((name) => ({ key: name, name }));
    expect(sitsOnPages([tabs, notes], 1, notes)).toBe(true);
    expect(sitsOnPages([tabs], 0, notes)).toBe(true);
    expect(sitsOnPages([tabs, player], 1, passage)).toBe(false);
    expect(sitsOnPages([tabs, player, passage], 2, passage)).toBe(false);
    expect(sitsOnPages([tabs], 0, player)).toBe(false);
    // A sheet over the page doesn't change whose layer the page is in.
    expect(sitsOnPages([tabs, notes, player], 2, notes)).toBe(true);
  });
});
