// What's waiting for this person, counted once for the rail, the sidebars and
// Today. Each part is only asked for when their role covers it.

import { usePausedGroups, usePending, useReports } from "@/lib/adminData";
import { allGroups, useCommunities } from "@/lib/chat";
import { useReady } from "@/lib/session";
import { useDashboard, useNotices, useTeamWaiting } from "@/lib/siteData";

export function useWaiting() {
  const { roles } = useReady();
  const reports = useReports("open", roles.safeguardingAdmin);
  const pending = usePending(roles.destinyOneAdmin);
  const paused = usePausedGroups(roles.safeguardingAdmin);
  const dashboard = useDashboard();
  const notices = useNotices();
  const communities = useCommunities();
  const team = useTeamWaiting();
  const failed = [
    reports.error && "reports",
    pending.error && "access requests",
    paused.error && "paused groups",
    (dashboard.error || dashboard.data?.failed) && "the shop",
    notices.error && "your inbox",
    communities.error && "messages",
    ...team.failed,
  ].filter((f): f is string => Boolean(f));

  return {
    reports: reports.data?.length ?? 0,
    requests: pending.data?.filter((m) => m.requestSubmittedAt).length ?? 0,
    paused: paused.data ?? [],
    orders: dashboard.data?.shop?.paidUnfulfilled ?? 0,
    lowStock: dashboard.data?.shop?.lowStock ?? [],
    unclaimed: team.unclaimed,
    leave: team.leave,
    notices: notices.data?.filter((n) => !n.read).length ?? 0,
    unreadChats: allGroups(communities.data).filter((g) => g.unreadCount > 0 && !g.muted && !g.archived).length,
    failed,
    loading: [reports, pending, paused, dashboard, notices, communities].some((q) => q.isLoading),
  };
}
