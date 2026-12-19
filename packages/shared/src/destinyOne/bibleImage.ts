// YouVersion's own artwork for a verse, from GET /images/{id}. Their answer is
// read cautiously: anything without a usable picture gives null, and the app
// draws its own card instead.

export interface D1VerseImage {
  url: string;
  width: number;
  height: number;
  /** "© YouVersion" */
  attribution: string | null;
}

export function verseImage(json: unknown): D1VerseImage | null {
  const top = json as { data?: unknown } | null;
  const image = ((top?.data ?? top) || {}) as { image_url?: unknown; url?: unknown; width?: unknown; height?: unknown; attribution?: unknown };
  const raw = typeof image.image_url === "string" ? image.image_url : typeof image.url === "string" ? image.url : "";
  const url = raw.startsWith("//") ? `https:${raw}` : raw;
  if (!url.startsWith("https://")) return null;
  const width = Number(image.width);
  const height = Number(image.height);
  return {
    url,
    width: width > 0 ? width : 1,
    height: height > 0 ? height : 1,
    attribution: typeof image.attribution === "string" ? image.attribution : null,
  };
}
