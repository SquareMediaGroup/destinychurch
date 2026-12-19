// Incoming links before Expo Router sees them. Something shared into Destiny
// One from another app (the share extension / share intent, expo-sharing)
// arrives as an expo-sharing://… link: send it to the "Share to a group"
// screen. Everything else goes where it was going.

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const host = new URL(path).hostname;
    if (host === "expo-sharing") return "/share";
    // Android delivers the end of "Connect YouVersion" as a link too.
    if (host === "youversion") return "/youversion";
  } catch {
    // A plain path, not a URL: leave it alone.
  }
  return path;
}
