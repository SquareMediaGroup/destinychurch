import { expect, test } from "@playwright/test";
import { verseImage } from "../../packages/shared/src/destinyOne/bibleImage";

test("reads a picture, adding https to a bare address", () => {
  expect(verseImage({ image_url: "//images.example/a.jpg", width: 1200, height: 1200, attribution: "© YouVersion" })).toEqual({
    url: "https://images.example/a.jpg",
    width: 1200,
    height: 1200,
    attribution: "© YouVersion",
  });
});

test("no usable address gives nothing", () => {
  expect(verseImage({ image_url: "http://insecure.example/a.jpg" })).toBeNull();
  expect(verseImage(null)).toBeNull();
});
