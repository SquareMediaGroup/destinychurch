// The website admin's own data: what Today, Inbox and Schedule show.
//
// These routes accept the app's token because the website lists them in
// lib/desktopApi.ts. The shapes mirror app/api/admin/{dashboard,health,
// notifications,schedule}.

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { can, isAdmin } from "@/lib/areas";
import { londonDay } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import { useReady } from "@/lib/session";
import { site } from "@/lib/site";

export interface Dashboard {
  shop: { lowStock: { id: string; name: string; units: number }[]; paidUnfulfilled: number } | null;
  /** Something couldn't be read, so the numbers may be short. */
  failed: boolean;
}

export interface Health {
  state: "ok" | "degraded" | "down" | "maintenance" | "unknown";
  title: string | null;
}

export interface Notice {
  id: number;
  summary: string;
  href: string;
  section: string;
  createdAt: string;
  read: boolean;
}

export interface ScheduleEntry {
  key: string;
  kind: "post" | "banner" | "popup" | "link";
  edge: "starts" | "ends";
  at: string;
  title: string;
  href: string;
  /** Switched off, so this time won't do anything until someone turns it on. */
  inactive: boolean;
}

const MINUTE = 60_000;
const NOTICES = ["site", "notices"] as const;

export function useDashboard() {
  const { roles } = useReady();
  return useQuery({ queryKey: ["site", "dashboard"], queryFn: () => site<Dashboard>("dashboard"), enabled: isAdmin(roles), refetchInterval: 5 * MINUTE });
}

export function useHealth() {
  const { roles } = useReady();
  return useQuery({ queryKey: ["site", "health"], queryFn: () => site<Health>("health"), enabled: isAdmin(roles), refetchInterval: 5 * MINUTE });
}

export function useNotices() {
  const { roles } = useReady();
  return useQuery({ queryKey: NOTICES, queryFn: () => site<Notice[]>("notifications"), enabled: isAdmin(roles), refetchInterval: MINUTE });
}

/** Design requests nobody has taken, and leave nobody has answered. */
export function useTeamWaiting() {
  const { roles } = useReady();
  const tickets = useQuery({ queryKey: ["site", "design/tickets"], queryFn: () => site<{ status: string }[]>("design/tickets"), enabled: can(roles, "design_admin"), refetchInterval: 5 * MINUTE });
  const leave = useQuery({ queryKey: ["site", "hr/leave"], queryFn: () => site<{ status: string }[]>("hr/leave"), enabled: can(roles, "hr_admin"), refetchInterval: 5 * MINUTE });
  return {
    unclaimed: tickets.data?.filter((t) => t.status === "open").length ?? 0,
    leave: leave.data?.filter((l) => l.status === "pending").length ?? 0,
    failed: [tickets.error && "design tickets", leave.error && "leave requests"].filter((f): f is string => Boolean(f)),
  };
}

/** Shown as read at once; if the website didn't take it, the next refresh puts it back. */
async function markRead(path: string, matches: (n: Notice) => boolean) {
  queryClient.setQueryData<Notice[]>(NOTICES, (old) => old?.map((n) => (matches(n) ? { ...n, read: true } : n)));
  try {
    await site(path, { method: "POST" });
  } finally {
    void queryClient.invalidateQueries({ queryKey: NOTICES });
  }
}
export const markNoticeRead = (id: number) => markRead(`notifications/${id}/read`, (n) => n.id === id);
export const markAllNoticesRead = () => markRead("notifications/read-all", () => true);

/** Something happening in the week: a church event, or a change to the website. */
export interface WeekItem {
  key: string;
  day: string;
  at: string;
  title: string;
  kind: "event" | "site";
  detail: string;
  inactive: boolean;
  /** A website address to open. */
  href: string;
}

const KIND: Record<ScheduleEntry["kind"], string> = { post: "Post", banner: "Banner", popup: "Popup", link: "Links page" };

/** Church events and website changes for seven London days, in time order. */
export function useWeek(days: string[]) {
  const { roles, chat } = useReady();
  const admin = isAdmin(roles);
  // A day either side, so the London day is right whatever the clocks are doing.
  const from = new Date(new Date(`${days[0]}T00:00:00Z`).getTime() - 86_400_000).toISOString();
  const to = new Date(new Date(`${days[6]}T00:00:00Z`).getTime() + 2 * 86_400_000).toISOString();
  const schedule = useQuery({
    queryKey: ["site", "schedule", days[0]],
    queryFn: () => site<{ entries: ScheduleEntry[]; failed: string[] }>(`schedule?${new URLSearchParams({ from, to })}`),
    enabled: admin,
    refetchInterval: 5 * MINUTE,
  });
  const events = useQuery({ queryKey: ["events"], queryFn: () => api.events(), enabled: chat, staleTime: 5 * MINUTE });

  const items: WeekItem[] = [
    ...(schedule.data?.entries ?? []).map((e) => ({
      key: e.key,
      day: londonDay(new Date(e.at)),
      at: e.at,
      title: e.title,
      kind: "site" as const,
      detail: `${KIND[e.kind]} ${e.edge === "starts" ? "goes live" : "comes down"}`,
      inactive: e.inactive,
      href: e.href,
    })),
    ...(events.data ?? []).map((e) => ({
      key: `${e.seriesKey}:${e.startsAt}`,
      day: londonDay(new Date(e.startsAt)),
      at: e.startsAt,
      title: e.name,
      kind: "event" as const,
      detail: e.location ?? "Church event",
      inactive: false,
      href: e.webUrl,
    })),
  ]
    .filter((i) => days.includes(i.day))
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  const failed = [
    ...(schedule.error ? ["website changes"] : schedule.data?.failed ?? []),
    ...(events.error ? ["church events"] : []),
  ];
  return { items, failed, loading: schedule.isLoading || events.isLoading, nextEvent: events.data?.find((e) => new Date(e.startsAt).getTime() > Date.now()) ?? null };
}
