// Destiny One — typed client for /api/app/v1/one/*.
//
// Framework-free (only `fetch`), so the Expo app uses it directly and tests can
// hand it a stub. Every method returns the envelope's `data` or throws a
// D1ApiError carrying the server's stable error code.

import type { D1BibleAudio, D1BibleSuggestions, D1BibleVersion, D1BibleVideo, D1Highlight, D1Note, D1YouVersionRequest, D1YouVersionTokens } from "./youversion";
import type { D1ComposedLayoutPrefs } from "./composedLayout";
import type {
  D1Checklist,
  D1ChecklistSubmitInput,
  D1ChecklistSubmitResult,
  D1RecentSongs,
  D1AwayInput,
  D1AwayResult,
  D1ChurchInfo,
  D1ConnectGroupDetail,
  D1GroupLinkInput,
  D1MinistryOption,
  D1ConnectGroups,
  D1EventTickets,
  D1Library,
  D1MyServing,
  D1RequestInput,
  D1ServicePlan,
  D1Serving,
  D1Church,
  D1EventRsvp,
  D1EventRsvpPeople,
  D1RsvpInput,
  D1AppConfig,
  D1SignUpRequest,
  D1JoinResult,
  D1CommunitySummary,
  D1Consent,
  D1Deletions,
  D1DirectoryEntry,
  D1Envelope,
  D1AccessRequest,
  D1ErrorBody,
  D1ErrorCode,
  D1EventRef,
  D1EventSummary,
  D1Export,
  D1FeedbackInput,
  D1GroupSummary,
  D1GroupDetail,
  D1Me,
  D1MembershipRole,
  D1Message,
  D1MessageHit,
  D1MessagePage,
  D1PollDraft,
  D1ScheduledMessage,
  D1Passage,
  D1DiscoverGroup,
  D1JoinRequest,
  D1ReadReceipts,
  D1UploadTicket,
} from "./types";

export class D1ApiError extends Error {
  constructor(
    readonly code: D1ErrorCode | "network",
    message: string,
    readonly httpStatus: number,
  ) {
    super(message);
    this.name = "D1ApiError";
  }
}

export interface DestinyOneClientOptions {
  /** Site origin, e.g. https://destinytees.uk — no trailing slash needed. */
  baseUrl: string;
  /** The current Supabase access token, or null when signed out. */
  getAccessToken: () => Promise<string | null> | string | null;
  fetchImpl?: typeof fetch;
  /** How long a call may take before it fails as "network". Default 30 seconds. */
  timeoutMs?: number;
}

const TIMEOUT_MS = 30_000;
/** Calls that copy files or gather a lot. */
const SLOW_MS = 120_000;

/**
 * Runs `work`, giving up after `ms`. Without this a request on a bad connection
 * can hang for minutes, and a message sits on "sending". Covers the whole call,
 * getting the access token and reading the reply included.
 */
async function within<T>(ms: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new D1ApiError("network", "That took too long.", 0));
      controller.abort();
    }, ms);
  });
  try {
    return await Promise.race([work(controller.signal), timeUp]);
  } finally {
    clearTimeout(timer);
  }
}

function xhrSend(method: string, url: string, headers: Record<string, string>, body: FormData) {
  return new Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.timeout = 60_000;
    xhr.onload = () =>
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
        json: async () => JSON.parse(xhr.responseText),
      });
    xhr.onerror = () => reject(new Error("Network request failed"));
    xhr.ontimeout = () => reject(new Error("Network request timed out"));
    xhr.send(body);
  });
}

export function createDestinyOneClient({ baseUrl, getAccessToken, fetchImpl, timeoutMs = TIMEOUT_MS }: DestinyOneClientOptions) {
  const root = `${baseUrl.replace(/\/$/, "")}/api/app/v1/one`;
  const doFetch = fetchImpl ?? fetch;

  function call<T>(method: string, path: string, body?: unknown, opts: { anonymous?: boolean; timeoutMs?: number } = {}): Promise<T> {
    return within(opts.timeoutMs ?? timeoutMs, (signal) => request<T>(method, path, body, opts, signal));
  }

  async function request<T>(method: string, path: string, body: unknown, opts: { anonymous?: boolean }, signal: AbortSignal): Promise<T> {
    const token = opts.anonymous ? null : await getAccessToken();
    let res: Response;
    try {
      res = await doFetch(`${root}${path}`, {
        method,
        headers: {
          Accept: "application/json",
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal,
      });
    } catch (err) {
      throw new D1ApiError("network", err instanceof Error ? err.message : "Network error", 0);
    }

    const json = (await res.json().catch(() => null)) as D1Envelope<T> | D1ErrorBody | null;
    if (!res.ok || !json || "error" in json) {
      const error = json && "error" in json ? json.error : null;
      throw new D1ApiError(
        error?.code ?? "unavailable",
        error?.message ?? "Something went wrong. Please try again.",
        res.status,
      );
    }
    return json.data;
  }

  /** Like `call`, but sends `file` as multipart/form-data instead of JSON. */
  async function callForm<T>(method: string, path: string, file: Blob): Promise<T> {
    const token = await getAccessToken();
    const body = new FormData();
    body.append("file", file);

    // React Native's file part ({ uri, name, type }) is refused by Expo's fetch
    // ("unsupported form data per implementation"), which used to surface as a
    // bogus "you're offline". XMLHttpRequest streams it from disk natively.
    const isNativeFilePart = typeof (file as unknown as { uri?: unknown }).uri === "string" && !(file instanceof Blob);
    let res: { ok: boolean; status: number; json: () => Promise<unknown> };
    try {
      const headers: Record<string, string> = {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      res =
        isNativeFilePart && typeof XMLHttpRequest !== "undefined"
          ? await xhrSend(method, `${root}${path}`, headers, body)
          : await doFetch(`${root}${path}`, { method, headers, body });
    } catch (err) {
      throw new D1ApiError("network", err instanceof Error ? err.message : "Network error", 0);
    }

    const json = (await res.json().catch(() => null)) as D1Envelope<T> | D1ErrorBody | null;
    if (!res.ok || !json || "error" in json) {
      const error = json && "error" in json ? json.error : null;
      throw new D1ApiError(
        error?.code ?? "unavailable",
        error?.message ?? "Something went wrong. Please try again.",
        res.status,
      );
    }
    return json.data;
  }

  const q = (params: Record<string, string | number | undefined>) => {
    const entries = Object.entries(params).filter(([, v]) => v !== undefined) as [string, string | number][];
    return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : "";
  };

  return {
    // ── App ──
    /** Minimum builds, maintenance switch. Sent without a token so it works signed out and the CDN can cache it. */
    appConfig: () => call<D1AppConfig>("GET", "/config", undefined, { anonymous: true }),

    // ── Account ──
    /** Links the signed-in account to its ChurchSuite record. Call after every sign-in. */
    link: () => call<D1Me>("POST", "/auth/link"),
    /**
     * Ask for an email sign-in code. The server sends one only if this email can get in, and always
     * answers the same, so it never reveals who is a member. Then verify with Supabase `verifyOtp`.
     */
    requestCode: (email: string) => call<{ sent: true }>("POST", "/auth/code", { email }, { anonymous: true }),
    /**
     * "New to Destiny Church?": ChurchSuite emails them a My ChurchSuite invite (mode "flow"),
     * or the server says which form to open instead (mode "link"). Same answer for every email.
     */
    join: (input: D1SignUpRequest) => call<D1JoinResult>("POST", "/auth/join", input, { anonymous: true }),
    /** Where to open the ChurchSuite sign-in (in an auth session browser). */
    churchSuiteStartUrl: (redirect: string, challenge: string) =>
      `${root}/auth/churchsuite/start${q({ redirect, challenge })}`,
    /** Swap the one-time code from the ChurchSuite redirect for a Supabase token hash. */
    exchangeChurchSuiteCode: (code: string, verifier: string) =>
      call<{ tokenHash: string; type: "magiclink" }>("POST", "/auth/churchsuite/exchange", { code, verifier }),
    me: () => call<D1Me>("GET", "/me"),
    /** Account settings. `readReceipts: false` stops sharing (and seeing) read receipts. */
    updateSettings: (input: { readReceipts?: boolean; prayerSummary?: boolean }) => call<D1Me>("PATCH", "/me/settings", input),
    /** Change my own name. */
    updateName: (firstName: string, lastName: string) => call<D1Me>("PATCH", "/me", { firstName, lastName }),
    /** For `onboarding: "request_needed"` — ask the church team for access. */
    requestAccess: (input: D1AccessRequest) => call<D1Me>("POST", "/me/access-request", input),
    acceptConsents: (consents: D1Consent[]) => call<D1Me>("POST", "/me/consents", { consents }),
    exportMyData: () => call<D1Export>("GET", "/me/export", undefined, { timeoutMs: SLOW_MS }),
    /** Change my sign-in email, step 1: emails a code to the new address. Send the ticket back with it. */
    startEmailChange: (email: string) => call<{ ticket: string }>("POST", "/me/email", { email }),
    /** Step 2: the code from that email. Refresh the Supabase session afterwards to pick up the new address. */
    confirmEmailChange: (ticket: string, code: string) => call<{ email: string }>("POST", "/me/email/confirm", { ticket, code }),
    /** Whether I already have a password (decides if changing it needs the current one). */
    hasPassword: () => call<{ hasPassword: boolean }>("GET", "/me/password"),
    /** Set or change my password. `current` is required when I already have one. */
    changePassword: (password: string, current?: string) => call<{ ok: true }>("POST", "/me/password", { password, current }),
    /** "Report a problem" and "Send feedback". Goes to the Destiny One Admins, not the safeguarding team. */
    sendFeedback: (input: D1FeedbackInput) => call<{ ok: true }>("POST", "/feedback", input),
    deleteAccount: () => call<{ deleted: true }>("DELETE", "/me", { confirm: "DELETE" }),
    registerPushToken: (token: string, platform: "ios" | "android") =>
      call<{ ok: true }>("POST", "/me/push-tokens", { token, platform }),
    /** Stop notifications: one device's token, or (`everywhere`) every device this account has. */
    unregisterPushToken: (input: { token?: string; everywhere?: boolean }) => call<{ ok: true }>("DELETE", "/me/push-tokens", input),
    /** The same for one device with no session left (it signed out offline). Sent without a token. */
    releasePushToken: (token: string, memberId: string) =>
      call<{ ok: true }>("POST", "/me/push-tokens/release", { token, memberId }, { anonymous: true }),
    /** Messages deleted in my groups since a time, for a phone that was offline when it happened. */
    deletions: (since?: string) => call<D1Deletions>("GET", `/deletions${q({ since })}`),
    /** Upload/replace my profile picture. `file` is a multipart form part (React Native's `{ uri, name, type }` shape works). */
    uploadAvatar: (file: Blob) => callForm<D1Me>("POST", "/me/avatar", file),
    removeAvatar: () => call<D1Me>("DELETE", "/me/avatar"),
    /** Hide someone's messages and notifications for me. They stay in every group; safeguarding can still see everything. */
    block: (memberId: string) => call<D1Me>("POST", `/members/${memberId}/block`),
    unblock: (memberId: string) => call<D1Me>("DELETE", `/members/${memberId}/block`),

    /** My one-to-one chat with DestinyAI (made the first time). Send to it like any group. */
    /** My chat with DestinyAI, or null while DestinyAI is switched off. */
    assistant: () => call<D1GroupSummary | null>("GET", "/assistant"),
    /** Questions to ask next in my DestinyAI chat, from its last few messages. */
    assistantFollowUps: () => call<{ questions: string[] }>("GET", "/assistant/follow-ups"),

    // ── Communities ──
    communities: () => call<D1CommunitySummary[]>("GET", "/communities"),
    community: (id: string) => call<D1CommunitySummary>("GET", `/communities/${id}`),
    createCommunity: (input: { name: string; description?: string }) =>
      call<D1CommunitySummary>("POST", "/communities", input),
    addCommunityMembers: (id: string, memberIds: string[], role: D1MembershipRole = "member") =>
      call<{ ok: true }>("POST", `/communities/${id}/members`, { memberIds, role }),
    removeCommunityMember: (id: string, memberId: string) =>
      call<{ ok: true }>("DELETE", `/communities/${id}/members`, { memberId }),
    leaveCommunity: (id: string) => call<{ ok: true }>("DELETE", `/communities/${id}/members`, {}),
    createGroup: (
      communityId: string,
      input: { name: string; link?: D1GroupLinkInput; description?: string; memberIds: string[] },
    ) => call<D1GroupDetail>("POST", `/communities/${communityId}/groups`, input),

    // ── Groups ──
    group: (id: string) => call<D1GroupDetail>("GET", `/groups/${id}`),
    /** Set/replace a group's icon. Any member can; `file` is a multipart form part like `uploadAvatar`. */
    uploadGroupIcon: (id: string, file: Blob) => callForm<D1GroupDetail>("POST", `/groups/${id}/icon`, file),
    removeGroupIcon: (id: string) => call<D1GroupDetail>("DELETE", `/groups/${id}/icon`),
    updateGroup: (id: string, input: { name?: string; link?: D1GroupLinkInput; description?: string | null; archived?: boolean }) =>
      call<D1GroupDetail>("PATCH", `/groups/${id}`, input),
    addGroupMembers: (id: string, memberIds: string[], role: D1MembershipRole = "member") =>
      call<{ ok: true }>("POST", `/groups/${id}/members`, { memberIds, role }),
    removeGroupMember: (id: string, memberId: string) =>
      call<{ ok: true }>("DELETE", `/groups/${id}/members`, { memberId }),
    leaveGroup: (id: string) => call<{ ok: true }>("DELETE", `/groups/${id}/members`, {}),
    /** Leaders: invite someone new by email. Staff confirm them before they join. */
    inviteToGroup: (id: string, input: { email: string; name: string; adult: boolean; note?: string }) =>
      call<{ ok: true }>("POST", `/groups/${id}/invites`, input),
    /** "I'm typing" — call at most every few seconds while the box has text. */
    typing: (id: string) => call<{ ok: true }>("POST", `/groups/${id}/typing`),
    archive: (id: string, archived: boolean) => call<{ ok: true }>("POST", `/groups/${id}/archive`, { archived }),
    /** Lock or unlock a chat for me: its pushes then say "New message" instead of the message. */
    lock: (id: string, locked: boolean) => call<{ ok: true }>("POST", `/groups/${id}/lock`, { locked }),
    mute: (id: string, until: string | null) => call<{ ok: true }>("POST", `/groups/${id}/mute`, { until }),
    markRead: (id: string, messageId: number) => call<{ ok: true }>("POST", `/groups/${id}/read`, { messageId }),

    // ── Messages ──
    messages: (groupId: string, opts: { before?: number; limit?: number } = {}) =>
      call<D1MessagePage>("GET", `/groups/${groupId}/messages${q(opts)}`),
    /** Group info → Photos and files: messages with a photo or file, paged like `messages`. */
    groupMedia: (groupId: string, opts: { before?: number; limit?: number } = {}) =>
      call<D1MessagePage>("GET", `/groups/${groupId}/media${q(opts)}`),
    /** `mentions`: ids of the group members "@named" in `body` (findMentions). */
    /** `clientId`: the same id on every try of one message, so a retry can't post it twice. */
    send: (groupId: string, input: { clientId?: string; body?: string; replyTo?: number; attachmentId?: string; poll?: D1PollDraft; event?: D1EventRef; prayer?: { text: string }; mentions?: string[] }) =>
      call<D1Message>("POST", `/groups/${groupId}/messages`, input),
    deleteMessage: (messageId: number) => call<{ ok: true }>("DELETE", `/messages/${messageId}`),
    /** Send a copy of a message to up to 5 other chats I can post in (not polls). */
    forward: (messageId: number, groupIds: string[]) => call<{ messages: D1Message[] }>("POST", `/messages/${messageId}/forward`, { groupIds }, { timeoutMs: SLOW_MS }),
    /** "Seen by" for one message: my own messages, or any message in a group I manage. */
    receipts: (messageId: number) => call<D1ReadReceipts>("GET", `/messages/${messageId}/receipts`),
    /** Group managers: pin (up to 3; a fourth unpins the oldest) or unpin a message. */
    pin: (messageId: number) => call<{ ok: true }>("POST", `/messages/${messageId}/pin`),
    unpin: (messageId: number) => call<{ ok: true }>("DELETE", `/messages/${messageId}/pin`),
    /** Change the text of my own message (within EDIT_WINDOW_MINUTES of sending). */
    editMessage: (messageId: number, body: string, mentions?: string[]) => call<D1Message>("PATCH", `/messages/${messageId}`, { body, mentions }),
    report: (messageId: number, reason: string) =>
      call<{ ok: true }>("POST", `/messages/${messageId}/report`, { reason }),
    react: (messageId: number, emoji: string) =>
      call<{ ok: true }>("POST", `/messages/${messageId}/reactions`, { emoji }),
    unreact: (messageId: number, emoji: string) =>
      call<{ ok: true }>("DELETE", `/messages/${messageId}/reactions`, { emoji }),
    /** Cast (or clear, with an empty array) this member's vote(s) on a poll message. */
    vote: (messageId: number, optionIds: string[]) =>
      call<{ ok: true }>("POST", `/messages/${messageId}/vote`, { optionIds }),
    /** A passage's words in the church's Bible (or `bibleId`), with its copyright line. "unavailable" when YouVersion can't be reached. */
    passage: (passageId: string, bibleId?: number, layout?: boolean) => call<D1Passage>("GET", `/bible/passage${q({ id: passageId, bible: bibleId ? String(bibleId) : undefined, layout: layout ? "1" : undefined })}`),
    /** YouVersion's verse of the day, in the church's Bible. */
    verseOfTheDay: () => call<D1Passage & { date: string }>("GET", "/bible/votd"),
    bibleAudio: (chapterId: string, bibleId?: number) => call<D1BibleAudio>("GET", `/bible/audio${q({ id: chapterId, bible: bibleId || undefined })}`),
    bibleSearch: (query: string) => call<D1Passage[]>("GET", `/bible/search${q({ q: query })}`, undefined, { timeoutMs: SLOW_MS }),
    bibleSuggest: (query: string) => call<D1BibleSuggestions>("GET", `/bible/suggest${q({ q: query })}`),
    bibleVideos: (page?: string) => call<{ videos: D1BibleVideo[]; next: string | null }>("GET", `/bible/videos${q({ page })}`, undefined, { timeoutMs: SLOW_MS }),
    bibleVersions: () => call<D1BibleVersion[]>("GET", "/bible/versions"),
    // The member's own YouVersion account (youversion.ts).
    allBibleNotes: (accessToken: string, page?: string) => call<{ notes: D1Note[]; next: string | null }>("POST", "/youversion", { action: "allNotes", accessToken, page } satisfies D1YouVersionRequest),
    editBibleNote: (accessToken: string, noteId: string, content: string) => call<{ ok: true }>("POST", "/youversion", { action: "editNote", accessToken, noteId, content } satisfies D1YouVersionRequest),
    youVersionStart: (challenge: string, state: string, nonce: string) => call<{ url: string }>("POST", "/youversion", { action: "start", challenge, state, nonce } satisfies D1YouVersionRequest),
    youVersionExchange: (code: string, verifier: string) => call<D1YouVersionTokens>("POST", "/youversion", { action: "exchange", code, verifier } satisfies D1YouVersionRequest),
    youVersionRefresh: (refreshToken: string) => call<D1YouVersionTokens>("POST", "/youversion", { action: "refresh", refreshToken } satisfies D1YouVersionRequest),
    highlights: (accessToken: string, bibleId: number, chapterId: string) => call<D1Highlight[]>("POST", "/youversion", { action: "highlights", accessToken, bibleId, chapterId } satisfies D1YouVersionRequest),
    setHighlight: (accessToken: string, bibleId: number, passageId: string, color: string | null) => call<{ ok: true }>("POST", "/youversion", { action: "highlight", accessToken, bibleId, passageId, color } satisfies D1YouVersionRequest),
    bibleNotes: (accessToken: string, bibleId: number, chapterId: string) => call<D1Note[]>("POST", "/youversion", { action: "notes", accessToken, bibleId, chapterId } satisfies D1YouVersionRequest),
    addBibleNote: (accessToken: string, bibleId: number, passageId: string, content: string) => call<{ ok: true }>("POST", "/youversion", { action: "addNote", accessToken, bibleId, passageId, content } satisfies D1YouVersionRequest),
    deleteBibleNote: (accessToken: string, noteId: string) => call<{ ok: true }>("POST", "/youversion", { action: "deleteNote", accessToken, noteId } satisfies D1YouVersionRequest),
    /** Take the verse card off my own message. */
    removeVerseCard: (messageId: number) => call<{ ok: true }>("DELETE", `/messages/${messageId}/verse`),
    /** Groups open to join in my communities (and that I'm not in): for under-18s, only ones marked suitable. */
    discoverGroups: () => call<D1DiscoverGroup[]>("GET", "/discover"),
    /** Ask to join a group in Discover, with an optional note. */
    requestJoin: (groupId: string, note?: string | null) => call<{ id: number }>("POST", `/groups/${groupId}/join-request`, { note: note ?? null }),
    /** Take back my waiting request. */
    withdrawJoin: (groupId: string) => call<{ ok: true }>("DELETE", `/groups/${groupId}/join-request`),
    /** Leaders: the requests waiting for this group. */
    joinRequests: (groupId: string) => call<D1JoinRequest[]>("GET", `/groups/${groupId}/join-requests`),
    /** Leaders: approve (adds them) or decline a request. */
    decideJoin: (requestId: number, approve: boolean) => call<{ ok: true }>("POST", `/join-requests/${requestId}`, { approve }),
    /** Leaders: show or hide the group in Discover, with its one-line description, meeting day and area. */
    setDiscover: (groupId: string, input: { on: boolean; blurb?: string | null; meetingDay?: number | null; meetingArea?: string | null }) =>
      call<{ ok: true }>("PATCH", `/groups/${groupId}/discover`, input),
    /** "I prayed" on a prayer request (not my own), or take it back. Returns the new count. */
    pray: (messageId: number) => call<{ count: number }>("POST", `/messages/${messageId}/pray`),
    unpray: (messageId: number) => call<{ count: number }>("DELETE", `/messages/${messageId}/pray`),
    /** Who tapped "I prayed" (current members of the group can ask). */
    prayedBy: (messageId: number) => call<{ people: { id: string; displayName: string }[] }>("GET", `/messages/${messageId}/pray`),
    /** Mark my own prayer request answered, with an optional short update. The group is told. */
    answerPrayer: (messageId: number, update?: string | null) => call<{ ok: true }>("POST", `/messages/${messageId}/answer`, { update: update ?? null }),
    /** A group's prayer requests, open and answered, newest first. */
    prayerRequests: (groupId: string) => call<D1Message[]>("GET", `/groups/${groupId}/prayers`),
    /** Close a poll now: its author, or a leader or admin. DestinyAI replies under it with the result. */
    closePoll: (messageId: number) => call<{ ok: true }>("POST", `/messages/${messageId}/close-poll`),
    /** Leaders and admins: the messages waiting to go out in this group (an empty list for anyone else). */
    scheduledMessages: (groupId: string) => call<D1ScheduledMessage[]>("GET", `/groups/${groupId}/scheduled`),
    /** Schedule a message (text, a photo, a poll or an event card) for a minute to 30 days ahead. `runAt` is an ISO time. */
    scheduleMessage: (groupId: string, input: { runAt: string; body?: string | null; attachmentId?: string | null; poll?: D1PollDraft | null; event?: D1EventRef | null; mentions?: string[] | null }) =>
      call<D1ScheduledMessage>("POST", `/groups/${groupId}/scheduled`, input),
    /** Change a scheduled message that hasn't gone out: its time, text or poll. */
    updateScheduledMessage: (groupId: string, jobId: number, input: { runAt?: string; body?: string | null; poll?: D1PollDraft | null; mentions?: string[] | null }) =>
      call<D1ScheduledMessage>("PATCH", `/groups/${groupId}/scheduled/${jobId}`, input),
    deleteScheduledMessage: (groupId: string, jobId: number) => call<{ ok: true }>("DELETE", `/groups/${groupId}/scheduled/${jobId}`),
    /** Send a scheduled message now rather than at its time. */
    sendScheduledNow: (groupId: string, jobId: number) => call<{ ok: true }>("POST", `/groups/${groupId}/scheduled/${jobId}/send`),
    /** Fresh links for cached attachments whose signed URLs have expired (links last an hour). */
    attachmentUrls: (groupId: string, attachmentIds: string[]) =>
      call<{ urls: { id: string; url: string | null }[] }>("GET", `/groups/${groupId}/attachments${q({ ids: attachmentIds.join(",") })}`),
    /** `durationMs` for voice notes. */
    requestUpload: (groupId: string, input: { mimeType: string; sizeBytes: number; durationMs?: number }) =>
      call<D1UploadTicket>("POST", `/groups/${groupId}/attachments`, input),

    /** Search your messages (groups you're in, since you joined; never deleted ones). Pass `groupId` to search one group. */
    searchMessages: (query: string, groupId?: string) => call<D1MessageHit[]>("GET", `/search/messages${q({ q: query, groupId })}`),

    /** Upcoming ChurchSuite events, for the Event attach picker and Upcoming events. */
    events: () => call<D1EventSummary[]>("GET", "/events"),
    /** Answer an event (status null clears it). */
    rsvp: (input: D1RsvpInput) => call<D1EventRsvp>("PUT", "/events/rsvp", input),
    /** Who's going: adult leaders only. */
    rsvpPeople: (seriesKey: string, startsAt: string) =>
      call<D1EventRsvpPeople>("GET", `/events/rsvp?seriesKey=${encodeURIComponent(seriesKey)}&startsAt=${encodeURIComponent(startsAt)}`),
    /** Whether DestinyAI composes layouts for me, and my choice. */
    composedLayoutPrefs: () => call<D1ComposedLayoutPrefs>("GET", "/composed-layouts"),
    setComposedLayouts: (enabled: boolean) => call<D1ComposedLayoutPrefs>("PUT", "/composed-layouts", { enabled }),
    /** The Church tab: live, next service, sermons, giving. */
    church: () => call<D1Church>("GET", "/church"),

    /** Serving-team checklists: my rota slots this week (null if ChurchSuite is down) and every team's checklists. */
    serving: () => call<D1Serving>("GET", "/checklists"),
    /** One checklist, with who's on the rota with me today. */
    checklist: (slug: string, date?: string) => call<D1Checklist>("GET", `/checklists/${encodeURIComponent(slug)}${q({ date })}`),
    /** Send a filled-in checklist. Saved, and emailed to the team's leaders. */
    submitChecklist: (slug: string, input: D1ChecklistSubmitInput) =>
      call<D1ChecklistSubmitResult>("POST", `/checklists/${encodeURIComponent(slug)}`, input),

    /** A service's running order. Only for people on the rota that day. */
    servicePlan: (id: number) => call<D1ServicePlan>("GET", `/service-plans/${id}`),
    /** The songs from the last service. */
    recentSongs: () => call<D1RecentSongs>("GET", "/songs"),

    /** Sermon videos and podcast episodes, paired. */
    library: () => call<D1Library>("GET", "/library"),
    /** My rota for the next six months, and my dates away. */
    myServing: () => call<D1MyServing>("GET", "/serving"),
    addAway: (input: D1AwayInput) => call<D1AwayResult>("POST", "/serving/away", input),
    removeAway: (id: number) => call<{ ok: true }>("DELETE", `/serving/away/${id}`),
    /** ChurchSuite small groups, and which are mine. */
    connectGroups: () => call<D1ConnectGroups>("GET", "/connect-groups"),
    connectGroup: (id: number) => call<D1ConnectGroupDetail>("GET", `/connect-groups/${id}`),
    /** Ask to join: pending until the leader says yes. */
    askToJoinConnectGroup: (id: number) => call<{ ok: true }>("POST", `/connect-groups/${id}/join`),
    /** Takes back a request that hasn't been answered. */
    undoConnectGroupRequest: (id: number) => call<{ ok: true }>("DELETE", `/connect-groups/${id}/join`),
    /** Join the chat of a Connect Group I'm in. Returns the chat's id. */
    joinConnectGroupChat: (id: number) => call<{ groupId: string }>("POST", `/connect-groups/${id}/chat`),
    /** The ministries a chat can be linked to. */
    ministries: () => call<D1MinistryOption[]>("GET", "/ministries"),
    eventTickets: (slug: string) => call<D1EventTickets>("GET", `/events/tickets${q({ slug })}`),
    churchInfo: () => call<D1ChurchInfo>("GET", "/church-info"),
    /** Get baptised, ask for prayer and so on: emailed to the church office. */
    sendRequest: (input: D1RequestInput) => call<{ ok: true }>("POST", "/requests", input),

    // ── Directory (leaders) ──
    directory: (query: string, communityId?: string) =>
      call<D1DirectoryEntry[]>("GET", `/directory${q({ q: query, communityId })}`),
  };
}

export type DestinyOneClient = ReturnType<typeof createDestinyOneClient>;
