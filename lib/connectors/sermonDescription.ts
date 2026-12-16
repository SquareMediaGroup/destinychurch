// The pure half of the YouTube connector, so it can be unit tested.

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

/**
 * What a sermon's description says about that sermon. The channel puts the same
 * welcome text under every video, and DestinyAI took it for what was preached
 * ("focused on worship, prayer, and growing together"), so any line another
 * video also has is left out. Empty when nothing was written about this one.
 */
export function ownDescription(video: { id: string; description: string }, archive: { id: string; description: string }[]): string {
  const shared = new Set(archive.filter((v) => v.id !== video.id).flatMap((v) => lines(v.description)));
  return lines(video.description)
    .filter((l) => !shared.has(l) && !/^(#\S+\s*)+$/.test(l))
    .join("\n");
}
