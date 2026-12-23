import { expect, test } from "@playwright/test";
import { hasLink, linkParts } from "../../apps/destiny-one/src/lib/links";

const urls = (text: string) => linkParts(text).flatMap((p) => (p.url ? [p.url] : []));

test("web links, with or without https", () => {
  expect(urls("See https://destinytees.uk/events. Then www.destinytees.uk/give!")).toEqual(["https://destinytees.uk/events", "https://www.destinytees.uk/give"]);
});

test("emails and UK phone numbers", () => {
  expect(urls("Call Sarah on 07700 900123 or email sarah@example.com.")).toEqual(["tel:07700900123", "mailto:sarah@example.com"]);
  expect(urls("+44 7700 900123")).toEqual(["tel:+447700900123"]);
  expect(urls("+44 (0)7700 900123")).toEqual(["tel:+447700900123"]);
  expect(urls("0141 616 6777")).toEqual(["tel:01416166777"]);
});

test("times, verses, dates and long numbers stay plain", () => {
  for (const text of ["Sunday at 10:30", "John 3:16", "On 22/12/2026", "Order 12345678901234", "Room 0123", "you@church"]) expect(hasLink(text), text).toBe(false);
});

test("nothing is lost", () => {
  const text = "a https://x.org, b www.y.org c 07700 900123 d";
  expect(linkParts(text).map((p) => p.text).join("")).toBe(text);
});
