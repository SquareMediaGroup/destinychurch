// Push notifications.
//
// Ask CONTEXTUALLY (docs/mobile-app-scope.md B.3) — e.g. just after someone
// joins their first group, with a line explaining what they'll get — never on
// first launch. A notification shows the group name, the sender and the first
// line of the message (lib/destinyOne/push.server.ts). `data.groupId` says
// which group to open on tap.

import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import type { D1Me } from "@destiny/shared";
import { activeMemberId } from "@/lib/accounts";
import { api } from "@/lib/api";
import { config } from "@/lib/config";
import { registerMessageCategory } from "@/lib/notificationActions";
import { currentOpenGroup } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";

let registeredToken: string | null = null;

/** Whose notifications this phone gets, kept on the phone so signing out offline still knows. */
interface Held {
  token: string;
  memberId: string;
}
const HELD = "d1.push.held.v1";
/** Tokens the server may still be sending to, for accounts that have gone from this phone. */
const RELEASES = "d1.push.releases.v1";
/** Signing out shouldn't hang on a bad connection. */
const SIGN_OUT_WAIT_MS = 8000;

async function load<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function save(key: string, value: unknown): Promise<void> {
  await (value === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, JSON.stringify(value))).catch(() => undefined);
}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out")), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function register(token: string): Promise<void> {
  const memberId = queryClient.getQueryData<D1Me | null>(["me"])?.id ?? activeMemberId();
  // This phone is this account's again: an earlier release mustn't undo that.
  await flushing?.catch(() => undefined);
  const waiting = await load<Held[]>(RELEASES);
  if (waiting?.some((r) => r.token === token)) await save(RELEASES, waiting.filter((r) => r.token !== token || r.memberId !== memberId));
  await api.registerPushToken(token, Platform.OS === "ios" ? "ios" : "android");
  registeredToken = token;
  if (memberId) await save(HELD, { token, memberId } satisfies Held);
}

/** For the chat being read right now, by the account it's open in. */
function isOnScreen(notification: Notifications.Notification): boolean {
  if (AppState.currentState !== "active") return false;
  const data = notification.request.content.data as { type?: unknown; groupId?: unknown; memberId?: unknown } | undefined;
  if (data?.type !== "message" || typeof data.groupId !== "string" || data.groupId !== currentOpenGroup()) return false;
  return typeof data.memberId !== "string" || data.memberId === activeMemberId();
}

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // The message is already appearing in front of them: no banner over it, and nothing left behind.
    const show = !isOnScreen(notification);
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: false, shouldSetBadge: show };
  },
});

/** Takes a chat's notifications out of Notification Center once it's been opened. */
export async function clearChatNotifications(groupId: string): Promise<void> {
  try {
    const mine = activeMemberId();
    for (const n of await Notifications.getPresentedNotificationsAsync()) {
      const data = n.request.content.data as { type?: unknown; groupId?: unknown; memberId?: unknown } | undefined;
      if (data?.type !== "message" || data.groupId !== groupId || (typeof data.memberId === "string" && data.memberId !== mine)) continue;
      await Notifications.dismissNotificationAsync(n.request.identifier);
    }
  } catch {
    // Not available (e.g. web). They stay until swiped away.
  }
}

/** The number on the app icon. Only set when it's different: setting it to 0 also empties Notification Center. */
export async function setBadge(count: number): Promise<void> {
  try {
    if ((await Notifications.getBadgeCountAsync()) !== count) await Notifications.setBadgeCountAsync(count);
  } catch {
    // Not available, or not allowed.
  }
}

export type PushResult = "registered" | "denied" | "unsupported";

export async function registerForPush(): Promise<PushResult> {
  if (!Device.isDevice || !config.easProjectId) return "unsupported";

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("messages", {
      name: "Messages",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return "denied";
  await registerMessageCategory();

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: config.easProjectId });
  await register(token);
  return "registered";
}

/** This device's token, without asking for permission. Null if not allowed (yet). */
async function currentToken(): Promise<string | null> {
  if (registeredToken) return registeredToken;
  if (!Device.isDevice || !config.easProjectId) return null;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return null;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId: config.easProjectId });
  return data;
}

/**
 * Signing out: stop the account's notifications on this phone, or on all its
 * phones (`everywhere`). If the server can't be told, this phone stops them
 * itself and tells the server later.
 */
export async function unregisterPush({ everywhere }: { everywhere: boolean }): Promise<void> {
  const held = await load<Held>(HELD);
  void setBadge(0);
  try {
    const token = held?.token ?? registeredToken ?? undefined;
    if (token || everywhere) await within(api.unregisterPushToken({ token, everywhere }), SIGN_OUT_WAIT_MS);
    registeredToken = null;
    await save(HELD, null);
  } catch {
    await releasePush();
  }
}

/** The account has gone from this phone with no session left to tell the server with. */
export async function releasePush(): Promise<void> {
  const held = await load<Held>(HELD);
  registeredToken = null;
  if (held) {
    const waiting = (await load<Held[]>(RELEASES)) ?? [];
    await save(RELEASES, [...waiting.filter((r) => r.token !== held.token || r.memberId !== held.memberId), held]);
    await save(HELD, null);
  }
  // Works offline on iPhone. The next account to register here turns it back on.
  await within(Notifications.unregisterForNotificationsAsync(), 3000).catch(() => undefined);
  void flushPushReleases();
}

/**
 * An account that isn't the open one was signed out here. Its notifications
 * normally moved to the open account long ago; if that never got through, stop them.
 */
export async function releasePushOf(memberId: string): Promise<void> {
  if ((await load<Held>(HELD))?.memberId !== memberId) return;
  await releasePush();
  await movePushToActiveAccount();
}

let flushing: Promise<void> | null = null;

/** Tell the server about any sign-outs it missed. Safe to call often. */
export function flushPushReleases(): Promise<void> {
  return (flushing ??= (async () => {
    const waiting = (await load<Held[]>(RELEASES)) ?? [];
    for (const r of waiting) {
      try {
        await within(api.releasePushToken(r.token, r.memberId), SIGN_OUT_WAIT_MS);
      } catch {
        continue; // still offline: next time
      }
      const left = (await load<Held[]>(RELEASES)) ?? [];
      await save(RELEASES, left.filter((x) => x.token !== r.token || x.memberId !== r.memberId));
    }
  })().finally(() => {
    flushing = null;
  }));
}

/**
 * After switching accounts: point this device's notifications at the account
 * now open. Registering moves the token over (one owner per token on the
 * server), so the account you left stops getting them. Never asks for
 * permission; if it hasn't been given, there's nothing to move.
 */
export async function movePushToActiveAccount(): Promise<void> {
  const token = await currentToken();
  if (!token) return;
  await register(token);
}

/** Whether it's the daily "people prayed for you", which opens the group's Prayer page. */
export function isPrayerSummary(response: Notifications.NotificationResponse): boolean {
  return (response.notification.request.content.data as { prayerSummary?: unknown } | undefined)?.prayerSummary === true;
}

/** The group a tapped notification refers to, if any. */
export function groupIdFrom(response: Notifications.NotificationResponse): string | null {
  const data = response.notification.request.content.data as { groupId?: unknown } | undefined;
  return typeof data?.groupId === "string" ? data.groupId : null;
}
