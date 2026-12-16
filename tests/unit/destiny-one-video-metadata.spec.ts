import { test, expect } from "@playwright/test";
import { UnreadableVideoError, stripVideoMetadata } from "../../packages/shared/src/destinyOne/videoMetadata";
import { pushTokenDeleteSchema, pushTokenReleaseSchema } from "../../lib/destinyOne/schemas";

/**
 * A phone writes where a video was filmed into the file. stripVideoMetadata
 * blanks it in place before upload: nothing may move, the picture and sound
 * must survive byte for byte, and a file it can't read must be refused.
 */

const u32 = (...n: number[]) => {
  const b = Buffer.alloc(n.length * 4);
  n.forEach((x, i) => b.writeUInt32BE(x, i * 4));
  return b;
};
const box = (type: string, ...parts: (Buffer | string)[]) => {
  const body = Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : p)));
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, "latin1"), body]);
};
const GPS = "+54.5742-001.2350+010/";

function track(kind: string, offset: number, sizes: number[], extra: Buffer[] = []) {
  return box(
    "trak",
    box("tkhd", "rotation"),
    box(
      "mdia",
      box("hdlr", u32(0, 0), kind, u32(0, 0, 0)),
      box("minf", box("stbl", box("stsc", u32(0, 1, 1, sizes.length, 1)), box("stsz", u32(0, 0, sizes.length, ...sizes)), box("stco", u32(0, 1, offset)))),
    ),
    ...extra,
  );
}

/** ftyp, mdat (picture, sound, a GPS track's samples), moov, a vendor box. */
function video({ gpsTrack = true, uuid = true } = {}) {
  const ftyp = box("ftyp", "qt  ");
  const at = ftyp.length + 8;
  const mdat = box("mdat", "PICTUREPICTURE", "SOUND", GPS);
  const moov = box(
    "moov",
    box("mvhd", "header"),
    track("vide", at, [7, 7], [box("udta", GPS), box("meta", GPS), box("tref", "cdsc")]),
    track("soun", at + 14, [5]),
    ...(gpsTrack ? [track("meta", at + 19, [10, GPS.length - 10])] : []),
    box("udta", box("\xa9xyz", GPS)),
    box("meta", "com.apple.quicktime.location.ISO6709", GPS),
  );
  return Buffer.concat([ftyp, mdat, moov, ...(uuid ? [box("uuid", GPS)] : [])]);
}

const io = (file: Buffer) => ({
  size: file.length,
  read: async (offset: number, length: number) => new Uint8Array(file.subarray(offset, offset + length)),
  write: async (offset: number, bytes: Uint8Array) => void file.set(bytes, offset),
});

test.describe("video location removal", () => {
  test("removes every copy of the location and leaves picture, sound and layout alone", async () => {
    const file = video();
    const before = Buffer.from(file);
    await stripVideoMetadata(io(file));
    const text = file.toString("latin1");
    expect(text).not.toContain("54.5742");
    expect(text).not.toContain("ISO6709");
    expect(text).not.toContain("udta");
    expect(text).toContain("PICTUREPICTURESOUND");
    expect(text).toContain("rotation");
    expect(file.length).toBe(before.length);
    expect(file.indexOf("moov")).toBe(before.indexOf("moov"));
    expect(text.split("trak").length - 1).toBe(2);
  });

  test("running it twice changes nothing more", async () => {
    const file = video();
    await stripVideoMetadata(io(file));
    const once = Buffer.from(file);
    await stripVideoMetadata(io(file));
    expect(file.equals(once)).toBe(true);
  });

  test("keeps track references when no track was removed", async () => {
    const file = video({ gpsTrack: false });
    await stripVideoMetadata(io(file));
    expect(file.toString("latin1")).toContain("tref");
  });

  test("refuses a file it can't be sure about", async () => {
    const cut = video().subarray(0, 60);
    const noIndex = Buffer.concat([box("ftyp", "qt  "), box("mdat", GPS)]);
    const squashed = Buffer.concat([box("ftyp", "qt  "), box("moov", box("cmov", GPS))]);
    for (const file of [cut, noIndex, squashed, Buffer.from("not a video at all")]) {
      await expect(stripVideoMetadata(io(Buffer.from(file)))).rejects.toThrow(UnreadableVideoError);
    }
  });
});

test.describe("push token removal", () => {
  const token = "ExponentPushToken[abc123]";
  test("sign-out names a device or every device, never neither", () => {
    expect(pushTokenDeleteSchema.safeParse({ token }).success).toBe(true); // app versions before this
    expect(pushTokenDeleteSchema.safeParse({ everywhere: true }).success).toBe(true);
    expect(pushTokenDeleteSchema.safeParse({}).success).toBe(false);
    expect(pushTokenDeleteSchema.safeParse({ everywhere: false }).success).toBe(false);
  });
  test("release without a session needs both the token and the member", () => {
    expect(pushTokenReleaseSchema.safeParse({ token }).success).toBe(false);
    expect(pushTokenReleaseSchema.safeParse({ token, memberId: "3f2b8f0e-6f43-4a58-9a52-0d5c1f7b2a10" }).success).toBe(true);
  });
});
