import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Shared workspace package ships raw TypeScript; Next must transpile it.
  transpilePackages: ["@destiny/shared"],
  // React's <ViewTransition> (app/admin/template.tsx) needs no flag since
  // Next 16.4 / React 19.3 — the old experimental.viewTransition option is gone.
  experimental: {
    // Server actions default to a 1MB body; the jobs form accepts a CV up to
    // 4MB (app/jobs/actions.ts), which with the other fields stays under
    // Vercel's 4.5MB function request limit.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  outputFileTracingIncludes: {
    "*": ["node_modules/ffmpeg-static/ffmpeg"],
  },
  // Serve the store at the legacy subdomain too: shop.destinytees.uk/* maps to
  // the canonical /shop/* pages. destinytees.uk/shop remains the default.
  // (The subdomain must also be added to the Vercel project's domains.)
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host", value: "shop.destinytees.uk" }],
          destination: "/shop",
        },
        {
          // Everything except framework internals and /public assets, so the
          // logo, fonts, Next chunks and API routes still resolve on the
          // subdomain. Product pages (/slug), /cart, /checkout map into /shop.
          source:
            "/:path((?!_next/|api/|img/|fonts/|og/|shop/|favicon|robots|sitemap|manifest|\\.well-known).*)",
          has: [{ type: "host", value: "shop.destinytees.uk" }],
          destination: "/shop/:path",
        },
      ],
    };
  },
  async redirects() {
    return [
      {
        // The on-site /live page and its chat were retired; old links and QR
        // codes go straight to the channel's live tab instead.
        source: "/live",
        destination: "https://www.youtube.com/destinychurchteesvalley/live",
        permanent: false,
      },
      {
        source: "/prayer-request",
        destination: "/connect-card",
        permanent: true,
      },
      {
        source: "/prayer-requests",
        destination: "/connect-card",
        permanent: true,
      },
      {
        // The 2025 annual report page was retired. /governance carries the
        // financial history it used to show, live from the Charity Commission,
        // so existing links land somewhere useful rather than on a 404.
        source: "/annual-report-2025",
        destination: "/governance",
        permanent: true,
      },
      {
        // There has never been a /youth-alpha page — Youth Alpha is a section
        // of /youth — but the course banner linked here, so banners already
        // saved with this link (and anything printed from them) still land.
        source: "/youth-alpha",
        destination: "/youth",
        permanent: true,
      },
      {
        // Destiny Recovery was rebranded to Destiny 12:2.
        source: "/destiny-recovery",
        destination: "/twelvetwo",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            // Stops other sites framing ours (clickjacking); same-origin
            // framing (e.g. admin previews) keeps working.
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
        ],
      },
      // Long-lived cache for static media in /public (PageSpeed flagged 5-minute
      // TTL on vercel.app). File names would need to change when the image does,
      // but for branded backgrounds this is fine.
      {
        source: "/img/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/og/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
  images: {
    // AVIF first for browsers that accept it (about 30% smaller than WebP at
    // the same quality); everyone else still gets WebP. Source files in
    // public/img stay WebP: the optimiser re-encodes them per request anyway.
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000, // 30 days
    remotePatterns: [
      {
        protocol: "https",
        hostname: "i.ytimg.com",
      },
      {
        protocol: "https",
        hostname: "storage.buzzsprout.com",
      },
{
        protocol: "https",
        hostname: "storage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "destinytees.uk",
      },
      {
        protocol: "https",
        hostname: "**.destinytees.uk",
      },
      {
        protocol: "https",
        hostname: "cdn.churchsuite.com",
      },
      {
        protocol: "https",
        hostname: "lwmnrbglbtbyypzcenzf.supabase.co",
      },
      {
        protocol: "https",
        hostname: "**.churchsuite.com",
      },
      {
        protocol: "https",
        hostname: "**.churchsuite.co.uk",
      },
    ],
  },
};

// Source maps go to Sentry (so stack traces show real file names) only when
// SENTRY_AUTH_TOKEN is set in the build environment; otherwise this wrapper
// just leaves the build as it was.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  telemetry: false,
});
