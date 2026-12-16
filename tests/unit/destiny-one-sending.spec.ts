import { test, expect } from "@playwright/test";
import { D1ApiError, createDestinyOneClient } from "../../packages/shared/src/destinyOne/client";
import { sendMessageSchema } from "../../lib/destinyOne/schemas";
import { FITTED, MAX_ZOOM, fittedSize, settle, zoomAbout } from "../../apps/destiny-one/src/lib/zoom";

const make = (fetchImpl: typeof fetch, token: () => Promise<string> = async () => "t") =>
  createDestinyOneClient({ baseUrl: "https://example.org", getAccessToken: token, fetchImpl, timeoutMs: 40 });
const never = new Promise<never>(() => undefined);

test.describe("requests give up on a bad connection", () => {
  const expectTimeout = async (p: Promise<unknown>) => {
    const err = await p.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(D1ApiError);
    expect((err as D1ApiError).code).toBe("network");
  };
  test("when the server never answers, and the request is cancelled", async () => {
    let signal: AbortSignal | null | undefined;
    await expectTimeout(make((async (_: unknown, init?: RequestInit) => ((signal = init?.signal), never)) as typeof fetch).me());
    expect(signal?.aborted).toBe(true);
  });
  test("when the reply never finishes", async () => {
    await expectTimeout(make((async () => ({ ok: true, status: 200, json: () => never })) as unknown as typeof fetch).me());
  });
  test("when the access token never comes", async () => {
    await expectTimeout(make((async () => never) as typeof fetch, () => never).me());
  });
  test("a normal answer still comes through", async () => {
    const client = make((async () => Response.json({ status: "ok", data: { id: "me" } })) as typeof fetch);
    expect(await client.me()).toEqual({ id: "me" });
  });
});

test("a send may carry the app's own id, which must be a UUID", () => {
  expect(sendMessageSchema.safeParse({ body: "hi" }).success).toBe(true); // older app versions
  expect(sendMessageSchema.safeParse({ body: "hi", clientId: "3f2b8f0e-6f43-4a58-9a52-0d5c1f7b2a10" }).success).toBe(true);
  expect(sendMessageSchema.safeParse({ body: "hi", clientId: "1" }).success).toBe(false);
  expect(sendMessageSchema.safeParse({ clientId: "3f2b8f0e-6f43-4a58-9a52-0d5c1f7b2a10" }).success).toBe(false);
});

test.describe("photo zoom", () => {
  const screen = { width: 400, height: 800 };
  const fitted = fittedSize({ width: 1000, height: 1000 }, screen);
  test("a photo is fitted to the screen", () => expect(fitted).toEqual({ width: 400, height: 400 }));
  test("the spot under the fingers stays there", () => {
    const z = zoomAbout({ scale: 2, x: 10, y: 20 }, 3, { x: 50, y: -60 });
    // Where that spot of the photo was, and is.
    expect((50 - z.x) / z.scale).toBeCloseTo((50 - 10) / 2);
    expect((-60 - z.y) / z.scale).toBeCloseTo((-60 - 20) / 2);
  });
  test("zoom stays within its limits", () => {
    expect(zoomAbout(FITTED, 99, { x: 0, y: 0 }).scale).toBe(MAX_ZOOM);
    expect(zoomAbout(FITTED, 0.2, { x: 0, y: 0 }).scale).toBe(1);
  });
  test("the photo can't be dragged off the screen", () => {
    expect(settle({ scale: 2, x: 999, y: 999 }, fitted, screen)).toEqual({ scale: 2, x: 200, y: 0 });
    expect(settle({ scale: 1, x: -50, y: 50 }, fitted, screen)).toEqual(FITTED);
  });
});
