import { SITE_ORIGIN } from "@/lib/appApi";

const hostOf = (value: string) =>
  value.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();

/**
 * The origin to build an emailed link on: the one the request came in on when
 * that is a host this app is served from, otherwise the site's own.
 *
 * These links carry a one-time token (password reset, email change), and
 * Origin / Host / X-Forwarded-Host are all request headers. Vercel overwrites
 * them today, but behind any proxy that passes them through, a request naming
 * someone else's host would email the victim a genuine link pointing at that
 * host, and clicking it would hand over the token. So the headers only ever
 * choose between hosts we already know.
 */
export function ownOrigin(headers: Headers): string {
  const forwardedHost = headers.get("x-forwarded-host") ?? headers.get("host");
  const forwardedProto = headers.get("x-forwarded-proto") ?? "https";
  const candidate = headers.get("origin") ?? (forwardedHost ? `${forwardedProto}://${forwardedHost}` : "");

  const known = [
    SITE_ORIGIN,
    "destinytees.uk",
    "www.destinytees.uk",
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
  ]
    .filter((value): value is string => Boolean(value))
    .map(hostOf);
  try {
    const url = new URL(candidate);
    const host = url.host.toLowerCase();
    if (known.includes(host)) return url.origin;
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    if (local && process.env.NODE_ENV !== "production") return url.origin;
  } catch {
    // No usable origin on the request: fall through to the site's own.
  }
  return SITE_ORIGIN;
}
