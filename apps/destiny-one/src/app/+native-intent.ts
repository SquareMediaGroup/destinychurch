// Incoming links before Expo Router sees them. Something shared into Destiny
// One from another app (the share extension / share intent, expo-sharing)
// arrives as an expo-sharing://… link: send it to the "Share to a group"
// screen. Everything else goes where it was going.

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const host = new URL(path).hostname;
    if (host === "expo-sharing") return "/share";
    // The Bible tab and Connect YouVersion went in 0.22.3: an old link opens the app.
    if (host === "bible" || host === "youversion") return "/chats";
  } catch {
    // A plain path, not a URL: leave it alone.
  }
  return path;
}
