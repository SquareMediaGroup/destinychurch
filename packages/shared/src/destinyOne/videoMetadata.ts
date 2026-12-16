// Takes the hidden details out of an MP4 / MOV before it leaves the phone.
//
// A phone writes where a video was filmed into the file, which could show
// where a child lives. It can be in several places: "udta" and "meta" boxes
// (iPhone and Android both use these), a vendor box at the top level, or a
// timed metadata track beside the picture and sound (action cameras).
//
// Everything is blanked IN PLACE: a box is renamed "free" (players skip it)
// and its contents zeroed, so nothing moves, the picture and sound are
// untouched, and a 150 MB video doesn't have to be rewritten or re-encoded.
// Only picture and sound tracks are kept.
//
// Pure: the caller supplies reading and writing, so it runs in tests too.

export interface VideoBytes {
  size: number;
  read: (offset: number, length: number) => Promise<Uint8Array>;
  write: (offset: number, bytes: Uint8Array) => Promise<void>;
}

/** The file isn't laid out as expected, so nothing can promise it's clean. Don't send it. */
export class UnreadableVideoError extends Error {
  constructor(why: string) {
    super(`Unreadable video: ${why}`);
    this.name = "UnreadableVideoError";
  }
}

interface Box {
  type: string;
  start: number;
  /** Where the contents start. */
  body: number;
  end: number;
}

const KEEP_TOP = new Set(["ftyp", "styp", "moov", "mdat", "moof", "mfra", "sidx", "ssix"]);
const KEEP_MOOV = new Set(["mvhd", "trak", "mvex", "iods"]);
const HIDDEN = new Set(["udta", "meta", "uuid"]);
const MAX_INDEX_BYTES = 64 * 1024 * 1024;
const ZEROS = 1024 * 1024;

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u64 = (v: DataView, at: number) => v.getUint32(at) * 2 ** 32 + v.getUint32(at + 4);

function header(b: Uint8Array, at: number, start: number, limit: number): Box {
  const v = view(b);
  if (at + 8 > b.length) throw new UnreadableVideoError("cut short");
  let size = v.getUint32(at);
  let head = 8;
  if (size === 1) {
    if (at + 16 > b.length) throw new UnreadableVideoError("cut short");
    size = u64(v, at + 8);
    head = 16;
  } else if (size === 0) size = limit - start;
  if (size < head || start + size > limit) throw new UnreadableVideoError("bad box size");
  return { type: String.fromCharCode(...b.subarray(at + 4, at + 8)), start, body: start + head, end: start + size };
}

/** The boxes directly inside b[from..to]. QuickTime may end a list with four zero bytes. */
function children(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let at = from;
  while (to - at >= 8) {
    const box = header(b, at, at, to);
    out.push(box);
    at = box.end;
  }
  return out;
}

/** Rename to "free" and zero the contents, keeping the size. */
function blank(b: Uint8Array, box: Box) {
  b.set([0x66, 0x72, 0x65, 0x65], box.start + 4);
  b.fill(0, box.body, box.end);
}

async function zero(video: VideoBytes, from: number, to: number) {
  const zeros = new Uint8Array(Math.min(ZEROS, Math.max(0, to - from)));
  for (let at = from; at < to; at += zeros.length) await video.write(at, zeros.subarray(0, Math.min(zeros.length, to - at)));
}

function find(b: Uint8Array, parent: Box, ...path: string[]): Box | null {
  let box: Box | null = parent;
  for (const type of path) {
    if (!box) return null;
    box = children(b, box.body, box.end).find((c) => c.type === type) ?? null;
  }
  return box;
}

/** Where a track's samples sit in the file. */
function sampleRanges(b: Uint8Array, trak: Box): [number, number][] {
  const stbl = find(b, trak, "mdia", "minf", "stbl");
  if (!stbl) return [];
  const boxes = children(b, stbl.body, stbl.end);
  const get = (type: string) => boxes.find((x) => x.type === type);
  const offsets = get("stco") ?? get("co64");
  const runs = get("stsc");
  const sizes = get("stsz");
  if (!offsets || !runs || !sizes) {
    if (!offsets && !runs && !sizes) return [];
    throw new UnreadableVideoError("incomplete metadata track");
  }
  const v = view(b);
  const room = (box: Box, bytes: number) => {
    if (box.body + bytes > box.end) throw new UnreadableVideoError("bad sample table");
  };
  room(offsets, 8);
  room(runs, 8);
  room(sizes, 12);
  const wide = offsets.type === "co64";
  const chunks = v.getUint32(offsets.body + 4);
  room(offsets, 8 + chunks * (wide ? 8 : 4));
  const runCount = v.getUint32(runs.body + 4);
  room(runs, 8 + runCount * 12);
  const fixed = v.getUint32(sizes.body + 4);
  const samples = v.getUint32(sizes.body + 8);
  if (!fixed) room(sizes, 12 + samples * 4);

  const out: [number, number][] = [];
  let sample = 0;
  let run = 0;
  for (let c = 0; c < chunks && sample < samples; c++) {
    while (run + 1 < runCount && v.getUint32(runs.body + 8 + (run + 1) * 12) <= c + 1) run++;
    const per = runCount ? v.getUint32(runs.body + 8 + run * 12 + 4) : 0;
    const start = wide ? u64(v, offsets.body + 8 + c * 8) : v.getUint32(offsets.body + 8 + c * 4);
    const take = Math.min(per, samples - sample);
    let bytes = 0;
    if (fixed) bytes = fixed * take;
    else for (let i = 0; i < take; i++) bytes += v.getUint32(sizes.body + 12 + (sample + i) * 4);
    sample += take;
    if (bytes) out.push([start, start + bytes]);
  }
  return out;
}

/** Blanks every hidden detail in the video. Throws UnreadableVideoError if it can't be sure it did. */
export async function stripVideoMetadata(video: VideoBytes): Promise<void> {
  const top: Box[] = [];
  for (let at = 0; at < video.size; ) {
    if (video.size - at < 8) {
      await zero(video, at, video.size);
      break;
    }
    const box = header(await video.read(at, Math.min(16, video.size - at)), 0, at, video.size);
    top.push(box);
    at = box.end;
  }

  const moovs = top.filter((b) => b.type === "moov");
  if (moovs.length !== 1) throw new UnreadableVideoError("no single index");
  const moov = moovs[0];
  if (moov.end - moov.start > MAX_INDEX_BYTES) throw new UnreadableVideoError("index too big");
  const b = await video.read(moov.start, moov.end - moov.start);
  if (b.length !== moov.end - moov.start) throw new UnreadableVideoError("cut short");
  const inner = children(b, moov.body - moov.start, b.length);
  if (inner.some((x) => x.type === "cmov")) throw new UnreadableVideoError("compressed index");

  const wipe: [number, number][] = [];
  const kept: Box[] = [];
  for (const box of inner) {
    if (!KEEP_MOOV.has(box.type)) {
      blank(b, box);
      continue;
    }
    if (box.type !== "trak") continue;
    const hdlr = find(b, box, "mdia", "hdlr");
    if (!hdlr || hdlr.body + 12 > hdlr.end) throw new UnreadableVideoError("track with no type");
    const kind = String.fromCharCode(...b.subarray(hdlr.body + 8, hdlr.body + 12));
    if (kind === "vide" || kind === "soun") {
      kept.push(box);
      continue;
    }
    // Samples of a fragmented file are listed elsewhere; phones don't film like that.
    if (top.some((x) => x.type === "moof")) throw new UnreadableVideoError("fragmented metadata track");
    wipe.push(...sampleRanges(b, box));
    blank(b, box);
  }
  if (!kept.length) throw new UnreadableVideoError("no picture or sound");
  const removedTrack = inner.filter((x) => x.type === "trak").length !== kept.length;

  for (const trak of kept) {
    for (const box of children(b, trak.body, trak.end)) {
      // "tref" may point at a track that has just gone.
      if (HIDDEN.has(box.type) || (removedTrack && box.type === "tref")) blank(b, box);
      if (box.type !== "mdia") continue;
      for (const part of children(b, box.body, box.end)) {
        if (HIDDEN.has(part.type)) blank(b, part);
        if (part.type === "minf") for (const x of children(b, part.body, part.end)) if (HIDDEN.has(x.type)) blank(b, x);
      }
    }
  }

  const media = top.filter((x) => x.type === "mdat");
  for (const [from, to] of wipe) {
    if (!media.some((m) => from >= m.body && to <= m.end)) throw new UnreadableVideoError("samples outside the media");
    await zero(video, from, to);
  }
  for (const box of top) {
    if (KEEP_TOP.has(box.type)) continue;
    await video.write(box.start + 4, new Uint8Array([0x66, 0x72, 0x65, 0x65]));
    await zero(video, box.body, box.end);
  }
  await video.write(moov.start, b);
}
