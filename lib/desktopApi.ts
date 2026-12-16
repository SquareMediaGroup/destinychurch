// Which parts of /api/admin the D1 Admin desktop app (apps/d1-admin) may call.
//
// The website signs admins in with a cookie. The desktop app has no cookie jar,
// so on the sections listed here a Supabase access token in
// `Authorization: Bearer …` stands in for it. Everything else under /api/admin
// (a person's own account and two-factor, signing out, onboarding) stays
// cookie-only, so a token on its own opens nothing the app doesn't use.
//
// Being listed only decides how the caller may identify themselves. What they
// can open is decided afterwards, exactly as on the website: two-factor, then
// ROUTE_RULES (lib/adminRoles.ts), then the route's own checks.
//
// Adding a section: list it here in the PR where the app starts using it, and
// make sure its handlers find the caller with adminCaller()
// (lib/adminCaller.server.ts) or middleware's x-dc-actor-* headers, never the
// cookie alone. tests/unit/desktop-api.spec.ts checks both.
//
// Edge-safe: middleware.ts imports this.

export const DESKTOP_API_SECTIONS = [
  "destiny-one",
  // Today, Inbox and Schedule. Open to every admin; each route returns only
  // what the caller's roles cover.
  "dashboard",
  "health",
  "notifications",
  "schedule",
  "search",
  // Store
  "store",
  "shop-hero",
  // Website
  "posts",
  "sermons",
  "training",
  "alpha-events",
  "featured-course",
  "events",
  "banner",
  "popup",
  "featured-event",
  "links",
  "nfc",
  "redirects",
  "song-requests",
  "talent-show",
  "analytics",
  "status",
  "revalidate",
  // Team
  "design",
  "hr",
  // System
  "users",
  "audit",
] as const;

/** Whether this path accepts the desktop app's token when there's no cookie session. */
export function acceptsDesktopToken(pathname: string): boolean {
  return DESKTOP_API_SECTIONS.some(
    (section) => pathname === `/api/admin/${section}` || pathname.startsWith(`/api/admin/${section}/`),
  );
}

/** The token from an Authorization header, or null when it isn't a bearer one. */
export function bearerToken(authorization: string | null | undefined): string | null {
  return /^Bearer\s+(\S+)$/i.exec((authorization ?? "").trim())?.[1] ?? null;
}
