"use client";

// The sidebar's health light, from /api/admin/health. Checked on load and
// every two minutes while the tab is visible. A failed check reads as
// "unknown" rather than "ok", so the light never claims all is well when it
// couldn't find out.

import { useEffect, useState } from "react";
import type { AdminHealth } from "@/app/api/admin/health/route";

const POLL_MS = 2 * 60_000;
const UNKNOWN: AdminHealth = { state: "unknown", open: 0, title: null };

export function useAdminHealth(): AdminHealth | null {
  const [health, setHealth] = useState<AdminHealth | null>(null);

  useEffect(() => {
    let active = true;

    async function check() {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/admin/health", { cache: "no-store" });
        const next = res.ok ? ((await res.json()) as AdminHealth) : UNKNOWN;
        if (active) setHealth(next);
      } catch {
        if (active) setHealth(UNKNOWN);
      }
    }

    void check();
    const timer = window.setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return health;
}

/** What the light says, in words a volunteer would use. */
export function healthLabel(health: AdminHealth | null): string {
  if (!health) return "Checking systems";
  switch (health.state) {
    case "ok":
      return "All systems working";
    case "maintenance":
      return "Planned maintenance";
    case "degraded":
      return health.open > 1 ? `${health.open} things running slowly` : "Something is running slowly";
    case "down":
      return health.open > 1 ? `${health.open} things are down` : "Something is down";
    default:
      return "Status unknown";
  }
}

export const HEALTH_DOT: Record<AdminHealth["state"] | "loading", string> = {
  ok: "bg-[#34c759]",
  maintenance: "bg-[#0a84ff]",
  degraded: "bg-[#ff9f0a]",
  down: "bg-[#ff3b30]",
  unknown: "bg-black/25 dark:bg-white/30",
  loading: "bg-black/15 dark:bg-white/20",
};
