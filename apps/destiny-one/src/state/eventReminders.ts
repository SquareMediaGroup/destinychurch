// Reminders for a church event, on this phone: the day before, and an hour
// before. They're the phone's own scheduled notifications, so nothing is sent
// to the server, and they still arrive with no signal.

import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { D1EventSummary } from "@destiny/shared";
import { activeMemberId } from "@/lib/accounts";
import { clock } from "@/lib/format";
import { memberStore } from "@/state/memberStore";

// Not backed up: a restored phone doesn't have the scheduled notifications, so it mustn't say a reminder is on.
const store = memberStore<{ events: Record<string, { startsAt: string; ids: string[] }> }>("d1.eventReminders.v1", { events: {} });
const HOUR = 3_600_000;
const CHANNEL = "events";

export type ReminderResult = "on" | "off" | "denied" | "too_late";

export function useReminder(event: D1EventSummary): boolean {
  return store.use().events[event.seriesKey]?.startsAt === event.startsAt;
}

const cancel = (ids: string[]) => Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));

export async function setReminder(event: D1EventSummary, on: boolean): Promise<ReminderResult> {
  const held = (await store.read()).events[event.seriesKey];
  if (!on) {
    if (held) await cancel(held.ids);
    await store.update(({ events }) => ({ events: Object.fromEntries(Object.entries(events).filter(([k]) => k !== event.seriesKey)) }));
    return "off";
  }
  const starts = Date.parse(event.startsAt);
  const times = [
    { at: starts - 24 * HOUR, body: `Tomorrow at ${clock(event.startsAt)}` },
    { at: starts - HOUR, body: `Starts at ${clock(event.startsAt)}` },
  ].filter((x) => x.at > Date.now() + 5_000);
  if (!times.length) return "too_late";
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: "Event reminders", importance: Notifications.AndroidImportance.DEFAULT });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return "denied";
  if (held) await cancel(held.ids);
  const ids: string[] = [];
  for (const x of times) {
    ids.push(
      await Notifications.scheduleNotificationAsync({
        content: { title: event.name, body: [x.body, event.location].filter(Boolean).join(", "), data: { type: "event", slug: event.slug, memberId: activeMemberId() } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(x.at), channelId: CHANNEL },
      }),
    );
  }
  await store.update(({ events }) => ({ events: { ...events, [event.seriesKey]: { startsAt: event.startsAt, ids } } }));
  return "on";
}

/** The event a tapped reminder is about, or null for any other notification. */
export function reminderSlug(response: Notifications.NotificationResponse): string | null {
  const data = response.notification.request.content.data as { type?: unknown; slug?: unknown } | undefined;
  return data?.type === "event" && typeof data.slug === "string" ? data.slug : null;
}

/** Signing an account out: its reminders stop. */
export function forgetReminders(memberId: string): void {
  store.forget(memberId);
  void Notifications.getAllScheduledNotificationsAsync()
    .then((all) => {
      const theirs = all.filter((n) => {
        const data = n.content.data as { type?: unknown; memberId?: unknown } | undefined;
        return data?.type === "event" && data.memberId === memberId;
      });
      return cancel(theirs.map((n) => n.identifier));
    })
    .catch(() => undefined);
}
