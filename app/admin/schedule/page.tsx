"use client";

// Schedule: everything set to go live or come down at a set time, a week at a
// time (posts, the sitewide banner, the popup, blocks on /links pages). The
// data comes from /api/admin/schedule, which only reads what the viewer's
// roles cover. Each entry links to where it's edited.

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  EmptyState,
  FailNote,
  LoadFailed,
  PageHeader,
  TableSkeleton,
  cardClass,
  ghostBtn,
} from "@/components/admin/AdminUI";
import {
  KIND_LABELS,
  addDays,
  dayKey,
  groupByDay,
  weekStart,
  type ScheduleEntry,
  type ScheduleKind,
} from "@/lib/adminSchedule";
import { fetchAdminJson, useAdminLoader } from "@/lib/useAdminLoader";

const KIND_STYLE: Record<ScheduleKind, { bar: string; icon: string }> = {
  post: { bar: "bg-[#0058b0]", icon: "article" },
  banner: { bar: "bg-[#c2560a]", icon: "campaign" },
  popup: { bar: "bg-[#7a2fa0]", icon: "ad" },
  link: { bar: "bg-[#1a7f37]", icon: "link" },
};

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const rangeFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

export default function SchedulePage() {
  const [start, setStart] = useState(() => weekStart(new Date()));
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [failedSources, setFailedSources] = useState<string[]>([]);

  const load = useCallback(async () => {
    const from = start.toISOString();
    const to = addDays(start, 7).toISOString();
    const data = await fetchAdminJson<{ entries: ScheduleEntry[]; failed: string[] }>(
      `/api/admin/schedule?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    );
    setEntries(data.entries ?? []);
    setFailedSources(data.failed ?? []);
  }, [start]);

  const { loading, loadFailed, reload } = useAdminLoader(load);
  const days = useMemo(() => groupByDay(start, entries), [start, entries]);
  // Read once per visit; render has to stay pure.
  const [now] = useState(() => Date.now());
  const todayKey = dayKey(new Date(now));
  const thisWeek = dayKey(start) === dayKey(weekStart(new Date(now)));

  const range = `${rangeFmt.format(start)} to ${rangeFmt.format(addDays(start, 6))}`;

  return (
    <div className="mx-auto max-w-3xl px-6 py-8 md:px-8 md:py-10">
      <PageHeader
        title="Schedule"
        subtitle="Everything set to go live or come down at a set time."
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous week"
              className={ghostBtn}
              onClick={() => setStart((s) => addDays(s, -7))}
            >
              <span className="material-symbols-rounded text-lg" aria-hidden="true">chevron_left</span>
            </button>
            <button
              type="button"
              className={ghostBtn}
              disabled={thisWeek}
              onClick={() => setStart(weekStart(new Date(now)))}
            >
              This week
            </button>
            <button
              type="button"
              aria-label="Next week"
              className={ghostBtn}
              onClick={() => setStart((s) => addDays(s, 7))}
            >
              <span className="material-symbols-rounded text-lg" aria-hidden="true">chevron_right</span>
            </button>
          </div>
        }
      />

      <p className="mb-4 text-[15px] font-semibold text-[#1d1d1f] dark:text-white">{range}</p>

      {failedSources.length > 0 && !loadFailed && (
        <FailNote className="mb-4" tone="warning" title={`Couldn't load ${failedSources.join(" and ")}.`}>
          Everything else this week is shown. Nothing has been changed.
        </FailNote>
      )}

      {loading ? (
        <TableSkeleton columns={2} />
      ) : loadFailed ? (
        <LoadFailed what="the schedule" onRetry={reload} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon="calendar_month"
          title="Nothing scheduled this week"
          hint="Posts, the banner, the popup and links page blocks with a go-live or take-down time show up here."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {days
            .filter((d) => d.entries.length > 0)
            .map((d) => (
              <section key={d.key}>
                <h2 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-[#6e6e73] dark:text-white/50">
                  {dayFmt.format(d.day)}
                  {d.key === todayKey && (
                    <span className="rounded-full bg-[#c2560a] px-2 py-px text-[11px] font-semibold text-white">
                      Today
                    </span>
                  )}
                </h2>
                <ul className={`overflow-hidden ${cardClass}`}>
                  {d.entries.map((e) => (
                    <ScheduleRow key={e.key} entry={e} past={new Date(e.at).getTime() < now} />
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}

function ScheduleRow({ entry, past }: { entry: ScheduleEntry; past: boolean }) {
  const style = KIND_STYLE[entry.kind];
  const verb =
    entry.edge === "starts" ? (past ? "Went live" : "Goes live") : past ? "Came down" : "Comes down";
  return (
    <li className="border-black/[0.08] dark:border-white/8 [&+&]:border-t">
      <Link
        href={entry.href}
        className={`flex min-h-[56px] items-center gap-3 px-4 py-2.5 transition hover:bg-black/[0.03] dark:hover:bg-white/5 ${
          entry.inactive ? "opacity-60" : ""
        }`}
      >
        <span className="w-12 shrink-0 text-sm tabular-nums text-[#6e6e73] dark:text-white/55">
          {timeFmt.format(new Date(entry.at))}
        </span>
        <span className={`h-8 w-[3px] shrink-0 rounded-full ${style.bar}`} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-[#1d1d1f] dark:text-white">
            {entry.title}
          </span>
          <span className="block text-xs text-[#6e6e73] dark:text-white/45">
            {KIND_LABELS[entry.kind]} · {verb}
            {entry.inactive && " · Switched off, so this won't happen until it's switched on"}
          </span>
        </span>
        <span className="material-symbols-rounded text-[18px] text-black/30 dark:text-white/30" aria-hidden="true">
          {style.icon}
        </span>
      </Link>
    </li>
  );
}
