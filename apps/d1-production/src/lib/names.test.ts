import assert from "node:assert/strict";
import { test } from "node:test";
import { sameName } from "./names.ts";

// The same pairs as crates/engine/tests/gear.rs.
test("names match the way people write them", () => {
  for (const [plan, other] of [["Carol: O Holy Night (Someone) - F", "O Holy Night"], ["Item: The King (A. Writer) - C", "The King"], ["Church News", "church news"], ["Way Maker - E", "Way Maker (Live)"]] as const) assert.ok(sameName(plan, other), plan);
  for (const [plan, other] of [["Luke 2:1-7", "1-7"], ["Welcome", "Welcome home"], ["", ""], ["(Instrumental)", ""], ["Prayer (Offering)", "Prayer (Healing)"]] as const) assert.ok(!sameName(plan, other), plan);
});
