import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkTicket, issueTicket } from "../../lib/destinyOne/emailChange";
import { ownOrigin } from "../../lib/ownOrigin";
import { linkState, readEmailLink, sealEmailLink } from "../../lib/portalEmailChange";

/** The staff portal's email-change link (lib/portalEmailChange.ts). */

const SECRET = "test-secret-that-is-long-enough-1234";
const LINK = { userId: "11111111-1111-1111-1111-111111111111", from: "old@example.org", to: "new@example.org" };

test("a link says whose account it is and where it's going", () => {
  expect(readEmailLink(sealEmailLink(LINK, SECRET), SECRET)).toEqual(LINK);
});

test("an expired, forged or tampered link is refused", () => {
  const token = sealEmailLink(LINK, SECRET);
  expect(readEmailLink(sealEmailLink(LINK, SECRET, -1), SECRET)).toBeNull();
  expect(readEmailLink(token, "another-secret")).toBeNull();
  expect(readEmailLink(`${token.slice(0, -4)}AAAA`, SECRET)).toBeNull();
  expect(readEmailLink("", SECRET)).toBeNull();
});

test("the link and the app's code ticket don't work as each other", () => {
  const ticket = issueTicket(LINK.userId, LINK.to, "123456", SECRET);
  expect(readEmailLink(ticket, SECRET)).toBeNull();
  expect(checkTicket(sealEmailLink(LINK, SECRET), LINK.userId, "123456", SECRET).ok).toBe(false);
});

test("a link works once, and dies if the email changes some other way", () => {
  expect(linkState(LINK, "Old@example.org")).toBe("good");
  expect(linkState(LINK, LINK.to)).toBe("done");
  expect(linkState(LINK, "third@example.org")).toBe("dead");
  expect(linkState(LINK, null)).toBe("dead");
});

test("asking for a change only sends the link", () => {
  const route = readFileSync(join(process.cwd(), "app/api/portal/me/route.ts"), "utf8");
  expect(route).toContain("sendPortalEmailLink(");
  // hr_staff is only written here for the name; the email waits for the link.
  expect(route.match(/from\("hr_staff"\)\.update\(([^)]*)\)/g)).toEqual([
    'from("hr_staff").update({ first_name, last_name })',
  ]);
});

test("an emailed link is never built on a host that isn't ours", () => {
  const site = ownOrigin(new Headers());
  expect(ownOrigin(new Headers({ origin: "https://evil.example" }))).toBe(site);
  expect(ownOrigin(new Headers({ "x-forwarded-host": "evil.example" }))).toBe(site);
  expect(ownOrigin(new Headers({ host: "www.destinytees.uk" }))).toBe("https://www.destinytees.uk");
});
