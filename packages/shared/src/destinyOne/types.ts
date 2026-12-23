// Destiny One — the wire types for /api/app/v1/one/*.
//
// Shared by the BFF (which produces them) and the Expo app (which consumes them
// through createDestinyOneClient), so a field rename breaks the type-check on
// both sides at once instead of silently at runtime on one.
//
// Deliberately absent from every type here: phone numbers, email addresses,
// dates of birth. The app never receives another person's contact details.
// (The one exception is D1CardContent's people: the pastors' and team's public
// work emails, already published on the church website, never a member's.)

import type { ChurchCardSet } from "../churchCards";
import type { D1ComposedLayout } from "./composedLayout";

export type D1MemberStatus = "pending" | "active" | "suspended" | "deleted";
/**
 * Account-level leader roles. All three carry the same powers (create groups and
 * communities, search the directory); they differ only in the tag shown beside
 * the person's name in chats and on their profile.
 */
export type D1LeaderRole = "admin" | "cg_leader" | "senior_leader";
export type D1MembershipRole = "admin" | "member";
/** "assistant" is the one-to-one chat with DestinyAI (outside every community). */
export type D1GroupKind = "announcements" | "group" | "assistant";
export type D1GroupState = "active" | "frozen" | "archived";
export type D1ConsentDocument = "privacy" | "terms" | "chat_review_notice";

/** Every response body. Mirrors lib/appApi.ts's AppEnvelope. */
export interface D1Envelope<T> {
  status: "ok" | "degraded";
  generatedAt: string;
  data: T;
  notice: string | null;
}

/** Body of every non-2xx response. `code` is stable; `message` is display copy. */
export interface D1ErrorBody {
  error: { code: D1ErrorCode; message: string };
}

export type D1ErrorCode =
  | "unauthenticated"
  /** Signed in, no invite: show the access request form (POST /me/access-request). */
  | "access_request_needed"
  /** Waiting for approval, or invite-only. Show `message`. */
  | "not_verified"
  | "consent_required"
  | "forbidden"
  | "not_found"
  | "invalid"
  | "rule_violation"
  | "rate_limited"
  | "unavailable"
  /** Supabase is down. `message` is OUTAGE_MESSAGE; link to D1_STATUS_URL. */
  | "outage";

/**
 * GET /config — read before sign-in. The app shows the update screen when its
 * native build number is below `minBuild` for its platform, and the
 * maintenance screen whenever `maintenanceMessage` is set. An app whose X.X
 * is older than `latestVersion` shows a dismissible "update available" prompt
 * once (see `optionalUpdate()`).
 */
export interface D1AppConfig {
  minBuild: { ios: number; android: number };
  /** Replaces the default update-screen copy. */
  forceUpdateMessage: string | null;
  /** When set, the app shows this instead of working. */
  maintenanceMessage: string | null;
  /** Where the Update button goes. */
  storeUrl: { ios: string; android: string };
  /** Newest version in the stores ("0.13"), or null when the prompt is off. Optional: older servers leave it out. */
  latestVersion?: string | null;
  /** What's in it, one line per feature (may be empty). */
  latestVersionNotes?: string[];
  /** DestinyAI switched on: its chat, "@DestinyAI" suggestions and its help. Optional: older servers leave it out (treat as on). */
  destinyAI?: boolean;
  /**
   * How people sign in. Optional: older servers leave it out, which means
   * email for everyone and no ChurchSuite button.
   *   churchSuite   — "Sign in with ChurchSuite" is set up: show it first.
   *   emailFor      — "admins": the email option is for church staff only.
   *   join          — what "New to Destiny Church?" does: "flow" asks for
   *                   name/email/DOB (POST /auth/join, ChurchSuite emails an
   *                   invite); "link" opens joinUrl.
   */
  signIn?: {
    churchSuite: boolean;
    emailFor: "admins" | "everyone";
    join: "flow" | "link";
    joinUrl: string;
    myChurchSuiteUrl: string;
  };
}

/** POST /auth/join, "New to Destiny Church?". */
export interface D1SignUpRequest {
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth: string;
}

export interface D1JoinResult {
  mode: "flow" | "link";
  url: string | null;
  myChurchSuiteUrl: string;
}

export interface D1Consent {
  document: D1ConsentDocument;
  version: string;
}

export interface D1Me {
  id: string;
  displayName: string;
  /** displayName is "firstName lastName". Members can change both themselves (PATCH /me). */
  firstName: string;
  lastName: string;
  /** Name changes still allowed in the current 30 days (2 in any 30 days). */
  nameChangesLeft: number;
  /** When the next name change is allowed; null while any are left. */
  nextNameChangeAt: string | null;
  /** Self-uploaded profile picture as a short-lived signed link (the bucket is private). Unlike displayName, members can set this themselves. */
  avatarUrl: string | null;
  /** People I've blocked: their messages are hidden for me and don't notify me. Never hides anything from safeguarding. */
  blocked: { id: string; displayName: string }[];
  /** Shares read receipts, and so sees other people's (Profile → Privacy and safety). On by default. */
  readReceipts: boolean;
  /** Opted in to one notification a day saying how many people prayed for their requests. Off by default. */
  prayerSummary: boolean;
  status: D1MemberStatus;
  roles: D1LeaderRole[];
  isAdult: boolean;
  /** Has staff access to the admin side (Destiny One or Safeguarding Admin, or Super Admin). Only used to check an "Add admin account". */
  isStaff: boolean;
  /** Notices accepted so far. */
  consents: (D1Consent & { acceptedAt: string })[];
  /** Notices still to accept before chat unlocks. Empty when all done. */
  outstandingConsents: D1Consent[];
  /** Verified by Destiny staff (invite or approval) or ChurchSuite. Unverified accounts stay `pending`. */
  verified: boolean;
  verification: "invite" | "admin" | "churchsuite" | null;
  /**
   * Which screen the app should show:
   *   active            → the app
   *   request_needed    → the access request form
   *   request_submitted → "waiting for approval"
   *   invite_only       → "ask for an invite"
   *   suspended         → "speak to the church office"
   */
  onboarding: "active" | "request_needed" | "request_submitted" | "invite_only" | "suspended";
  /** Copy for the non-active states, so the wording can change without an app release. */
  onboardingMessage: string | null;
}

export interface D1AccessRequest {
  /** Their real name, as the church knows them. */
  name: string;
  /** YYYY-MM-DD. Optional; staff confirm age when approving. Only the 18th birthday is kept. */
  dateOfBirth?: string;
  /** e.g. "I serve on the Media team". Up to 500 characters. */
  note?: string;
}

export interface D1LastMessage {
  id: number;
  senderName: string | null;
  /** First line of the body, or null for an attachment-only / deleted message. */
  preview: string | null;
  hasAttachment: boolean;
  deleted: boolean;
  createdAt: string;
}

/** What a chat is for: a ministry (Production, Worship) or a ChurchSuite Connect Group. Many chats have neither. */
export type D1GroupLink = { kind: "ministry"; id: string; name: string } | { kind: "connect"; id: number; name: string };

/** What a leader picks when linking a chat. null unlinks it. */
export type D1GroupLinkInput = { kind: "ministry"; id: string } | { kind: "connect"; id: number } | null;

export interface D1MinistryOption {
  id: string;
  name: string;
}

export interface D1GroupSummary {
  id: string;
  /** Null only for the chat with DestinyAI, which belongs to no community. */
  communityId: string | null;
  kind: D1GroupKind;
  name: string;
  /** The ministry's name. Kept for app versions before 0.23.1; use `link`. */
  department: string | null;
  /** Left out by servers before 0.23.1. */
  link?: D1GroupLink | null;
  /** Short-lived signed link to the group's picture, or null when it hasn't set one. */
  iconUrl: string | null;
  state: D1GroupState;
  /** Why it's frozen, in plain words. Null unless state is "frozen". */
  frozenReason: string | null;
  myRole: D1MembershipRole;
  unreadCount: number;
  muted: boolean;
  /** Hidden from the Chats list by this person (and silenced). Per person, not per group. */
  archived: boolean;
  /**
   * Locked by this person: the app asks for Face ID to open it, and its push
   * notifications say "New message" without the message. Per person.
   */
  locked: boolean;
  lastMessage: D1LastMessage | null;
}

export interface D1CommunitySummary {
  id: string;
  name: string;
  description: string | null;
  myRole: D1MembershipRole;
  /** They can start a group here: any leader, or a community admin. Adding people to the community is checked separately. */
  canManage: boolean;
  announcementsGroupId: string | null;
  /** Only the groups the caller is in. */
  groups: D1GroupSummary[];
}

export interface D1GroupMember {
  id: string;
  displayName: string;
  role: D1MembershipRole;
  /** Their tag in chats: the highest of their account roles, or null for an ordinary member. */
  tag: D1LeaderRole | null;
  joinedAt: string;
  /** Only sent to people who can manage the group, who need it to keep the 2-adult rule. */
  isAdult?: boolean;
}

/** A message's verse card: which passage, in which Bible. */
export interface D1VerseRef {
  passageId: string;
  bibleId: number;
  /** "John 3:16" */
  label: string;
}

/** A passage's words, from YouVersion through our cache. */
export interface D1Passage {
  passageId: string;
  bibleId: number;
  /** As YouVersion writes it: "John 3:16". */
  reference: string;
  text: string;
  /** "NIVUK" */
  abbreviation: string | null;
  /** "New International Version (Anglicised)" */
  versionTitle: string | null;
  /** The publisher's copyright line, shown under every passage. */
  copyright: string | null;
  /** On bible.com, which opens the Bible App when it is installed. */
  webUrl: string;
  /** Headings and verse numbers, when asked for (layout=1) and the markup was understood. */
  blocks?: D1PassageBlock[];
}

export type D1PassageBlock =
  | { type: "heading"; text: string }
  /** One paragraph or line of poetry (indent 1-4). A verse with no number runs on from the one before. */
  | { type: "paragraph"; indent: number; verses: { number?: string; text: string }[] };

/** A group offered in Discover groups, with the asking member's own request (if any). */
export interface D1DiscoverGroup {
  groupId: string;
  communityId: string;
  communityName: string;
  name: string;
  /** The leaders' one-line description. */
  blurb: string | null;
  /** 1 = Monday ... 7 = Sunday; null when it varies. */
  meetingDay: number | null;
  meetingArea: string | null;
  /** A safeguarding admin has marked it suitable for under-18s. */
  u18Suitable: boolean;
  memberCount: number;
  /** This member's waiting request, if they've asked. */
  requestId: number | null;
  /** When a declined member can ask again, if they were declined in the last 30 days. */
  declinedUntil: string | null;
}

/** A request to join a group, as its leaders see it. */
export interface D1JoinRequest {
  id: number;
  groupId: string;
  member: { id: string; displayName: string };
  /** The note they wrote, if any. */
  note: string | null;
  createdAt: string;
}

/** How a group is set up in Discover (leaders only). */
export interface D1DiscoverSettings {
  on: boolean;
  blurb: string | null;
  meetingDay: number | null;
  meetingArea: string | null;
  /** Set by a safeguarding admin, never by leaders. */
  u18Suitable: boolean;
}

export interface D1GroupDetail extends D1GroupSummary {
  description: string | null;
  members: D1GroupMember[];
  canManage: boolean;
  canPost: boolean;
  /** Pinned messages, newest pin first (at most 3). Only ones the caller can see. */
  pinned: D1Message[];
  /** How it appears in Discover groups; leaders only. */
  discover?: D1DiscoverSettings;
  /** Requests to join waiting for a leader; leaders only. */
  pendingJoinRequests?: number;
  /** Current counts against the rules, for leaders. */
  rules?: { members: number; adults: number; minMembers: number; minAdults: number };
}

export interface D1Attachment {
  id: string;
  mimeType: string;
  sizeBytes: number | null;
  /** Voice notes and videos: the length in milliseconds. */
  durationMs?: number | null;
  /** Videos: when the file is deleted from storage (28 days after it was sent). */
  expiresAt?: string | null;
  /** Videos: the file has been deleted; the message stays as a placeholder. */
  expired?: boolean;
  /** Short-lived signed URL. Re-fetch the page to get a fresh one. */
  url: string | null;
}

/** A link's preview, fetched once by the server after sending (the phone never contacts the site for it). */
export interface D1LinkPreview {
  url: string;
  title: string;
  description: string | null;
  siteName: string | null;
  /** https only. The one thing the phone loads from the site. */
  imageUrl: string | null;
}

export interface D1Reaction {
  emoji: string;
  count: number;
  mine: boolean;
}

/**
 * A ChurchSuite event, captured as of when it was shared into the chat. Not a
 * live mirror of ChurchSuite — the card shows what the event looked like at
 * send time, so a chat history doesn't retroactively change as the calendar
 * is edited. Tapping the card always opens `webUrl`, which is live.
 */
export interface D1EventContent {
  kind: "event";
  event: {
    seriesKey: string;
    slug: string;
    name: string;
    startsAt: string;
    location: string | null;
    imageUrl: string | null;
    webUrl: string;
  };
}

export interface D1PollOption {
  id: string;
  label: string;
}

export interface D1PollTally {
  optionId: string;
  count: number;
}

export interface D1PollContent {
  kind: "poll";
  poll: {
    id: string;
    question: string;
    options: D1PollOption[];
    allowMultiple: boolean;
    /** How many distinct members have voted at all. */
    totalVoters: number;
    votes: D1PollTally[];
    /** This member's current choice(s). Empty if they haven't voted. */
    myOptionIds: string[];
    /** When voting stops, if the poll has a deadline. Filled in by the server from the message row. */
    closesAt?: string | null;
    /** When voting actually stopped (at the deadline, or closed by hand). Voting is refused from then on. */
    closedAt?: string | null;
  };
}

/** A sermon from the YouTube archive, played in the chat with an embedded player (DestinyAI's share_sermon). */
export interface D1SermonContent {
  kind: "sermon";
  sermon: {
    videoId: string;
    title: string;
    speaker: string | null;
    thumbnailUrl: string;
    publishedAt: string;
    durationSeconds: number | null;
  };
}

/**
 * Church cards DestinyAI attaches to an answer: people (pastors and team) and
 * info cards (ministry, visit, giving, live, course, job, weather, directions,
 * shop). Built on the server from structured data and stored as sent, with
 * every link and photo already absolute. See ../churchCards.ts.
 */
export interface D1CardContent {
  kind: "card";
  cards: ChurchCardSet;
}

/**
 * A prayer request (1.2). A message like any other (sealed, reportable, kept a
 * year); others tap "I prayed", and the person who asked can mark it answered.
 */
export interface D1PrayerContent {
  kind: "prayer";
  prayer: {
    text: string;
    /** How many people have tapped "I prayed". Names are fetched on request (api.prayedBy). */
    prayedCount: number;
    /** Whether this member has. */
    iPrayed: boolean;
    /** When its author marked it answered; null while it is open. */
    answeredAt: string | null;
    /** The author's short update when they marked it answered, if they wrote one. */
    answerUpdate: string | null;
  };
}

export type D1MessageContent = D1EventContent | D1PollContent | D1SermonContent | D1CardContent | D1PrayerContent;

/** What the app sends to create a poll — the server mints option ids and tallies. */
export interface D1PollDraft {
  question: string;
  options: string[];
  allowMultiple: boolean;
  /** ISO time voting stops. Omitted for no deadline. */
  closesAt?: string | null;
  /** Pin DestinyAI's result message when the poll closes (group admins only). */
  pinResult?: boolean;
}

/**
 * A message a leader has scheduled and that hasn't gone out yet. The text is
 * opened for the leaders and admins of the group, who can edit, send now or
 * delete it; members never see this.
 */
export interface D1ScheduledMessage {
  id: number;
  groupId: string;
  /** When it will be sent (ISO). */
  runAt: string;
  createdBy: { id: string; displayName: string } | null;
  body: string | null;
  attachmentId: string | null;
  poll: D1PollDraft | null;
  event: D1EventRef | null;
  /** Always "pending" in a list; "running" only for a moment at send time. */
  status: "pending" | "running";
}

/** What the app sends to attach an event — the server re-fetches and snapshots it. */
export interface D1EventRef {
  seriesKey: string;
  slug: string;
}

/** A ChurchSuite event, as offered in the app's event picker. */
export interface D1EventSummary {
  seriesKey: string;
  slug: string;
  name: string;
  startsAt: string;
  location: string | null;
  thumbnailUrl: string | null;
  /** The event's page on the website (What's On). */
  webUrl: string;
  /** When this occurrence ends. Optional: older servers leave it out. */
  endsAt?: string;
  /** Plain-text description, up to ~300 characters (may be empty). */
  summary?: string;
  /** A larger picture for the event page. */
  imageUrl?: string | null;
  /** ChurchSuite's page for signing up or buying a ticket. null when there's no sign-up; left out by older servers. */
  signupUrl?: string | null;
  /** Answers for this occurrence. Left out by older servers. */
  rsvp?: D1EventRsvp;
}

/** "Not going" is no answer at all. */
export type D1RsvpStatus = "going" | "maybe";

/** Counts are for everyone; names are only for leaders and admins (D1EventRsvpPeople). */
export interface D1EventRsvp {
  going: number;
  maybe: number;
  mine: D1RsvpStatus | null;
}

/** What the app sends to answer: the event, the occurrence (its start), and the answer (null clears it). */
export interface D1RsvpInput {
  seriesKey: string;
  slug: string;
  startsAt: string;
  status: D1RsvpStatus | null;
}

// ── Serving-team checklists (Church tab) ──

/** One part of a checklist, such as "Before the service". */
export interface D1ChecklistPhase {
  name: string;
  items: string[];
}

export interface D1ChecklistSummary {
  slug: string;
  name: string;
  taskCount: number;
}

export interface D1ServingTeam {
  slug: string;
  name: string;
  checklists: D1ChecklistSummary[];
}

/** Someone else on the same rota date. First name and role only. */
export interface D1ServingWith {
  firstName: string;
  role: string | null;
}

/** A rota slot of mine in the next week that has a checklist. */
export interface D1ServingSlot {
  checklistSlug: string;
  checklistName: string;
  teamName: string;
  /** When the rota date starts (ISO). */
  startsAt: string;
  /** The service day in Europe/London, YYYY-MM-DD. */
  serviceDate: string;
  role: string | null;
  with: D1ServingWith[];
}

export interface D1Serving {
  /** My rota slots with a checklist, soonest first. null when ChurchSuite couldn't be read: show the team list. */
  upcoming: D1ServingSlot[] | null;
  teams: D1ServingTeam[];
  /** Service plans for the days I'm on the rota this week, soonest first. Missing from older servers; empty when there are none. */
  plans?: D1ServicePlanSummary[];
}

/** A ChurchSuite Planning service plan, for people on the rota that day. */
export interface D1ServicePlanSummary {
  id: number;
  name: string;
  /** YYYY-MM-DD, the service day. */
  date: string;
  /** HH:MM, UK time. Empty when the plan has no time. */
  time: string;
}

export interface D1PlanSong {
  artist: string | null;
  /** "G", "Bb", "Em" */
  key: string | null;
  /** Beats a minute. */
  tempo: number | null;
  /** "4/4" */
  meter: string | null;
  spotifyUrl: string | null;
}

export interface D1PlanItem {
  id: number;
  name: string;
  /** HH:MM, UK time. */
  time: string;
  minutes: number | null;
  comment: string | null;
  /** First names of who's down for this part. */
  people: string[];
  /** Notes for a team, such as "Sound". `mine` when I'm serving on that team. */
  notes: { team: string; note: string; mine: boolean }[];
  /** Set when the item is a song. */
  song: D1PlanSong | null;
}

export interface D1ServicePlan extends D1ServicePlanSummary {
  items: D1PlanItem[];
}

/** The songs from the last service, for everyone. */
export interface D1RecentSongs {
  /** YYYY-MM-DD. null when there's nothing to show. */
  date: string | null;
  songs: { name: string; artist: string | null; spotifyUrl: string | null }[];
}

export interface D1Checklist {
  slug: string;
  name: string;
  teamName: string;
  phases: D1ChecklistPhase[];
  /** Numbers asked for when sending, such as "Attendance". */
  counts: string[];
  /** Today's rota team for this checklist, from ChurchSuite (first names). Empty when unknown. */
  servingWith: string[];
}

export interface D1ChecklistSubmitInput {
  /** YYYY-MM-DD */
  serviceDate: string;
  /** The items ticked, by their text. */
  done: string[];
  counts: Record<string, number>;
  wentWell?: string;
  notWell?: string;
  improvements?: string;
  servedWith: string[];
}

export interface D1ChecklistSubmitResult {
  done: number;
  total: number;
  notDone: string[];
  /** How many team leaders it was emailed to (0 = saved for admins only). */
  emailedTo: number;
}

/** Who has answered, for leaders and admins only. */
export interface D1EventRsvpPeople {
  going: { id: string; displayName: string }[];
  maybe: { id: string; displayName: string }[];
}

/** A sermon on the Church tab (a YouTube video). */
export interface D1Sermon {
  /** The YouTube video id. */
  id: string;
  title: string;
  speaker: string | null;
  thumbnailUrl: string;
  publishedAt: string;
  durationSeconds: number | null;
}

/** Everything on the Church tab except events (those come from /events, with RSVPs). */
export interface D1Church {
  /** null when the live status couldn't be checked. */
  live: { live: boolean; videoId: string | null; title: string | null; scheduledFor: string | null } | null;
  nextService: { startsAt: string; label: string };
  /** Newest first. Empty when YouTube couldn't be reached (see degraded). */
  sermons: D1Sermon[];
  /** The website's giving page. Opened in Safari, outside the app (App Store rules on donations). */
  giveUrl: string;
  /** The YouTube channel, for "See all" and when sermons can't load. */
  channelUrl: string;
  /** Something couldn't be loaded; the app shows what it has. */
  degraded: boolean;
}

export interface D1Message {
  id: number;
  groupId: string;
  sender: { id: string; displayName: string } | null;
  /** Null when deleted: the content is kept for safeguarding review, never shown. */
  body: string | null;
  replyTo: number | null;
  attachment: D1Attachment | null;
  /** A poll or event embed. Independent of `body`/`attachment` — a message can carry just this. */
  content: D1MessageContent | null;
  reactions: D1Reaction[];
  createdAt: string;
  /** Set when the sender edited the text (shown as "Edited"). Earlier versions are kept for safeguarding review only. */
  editedAt: string | null;
  /** Member ids "@mentioned" in the text (only current members of the group). */
  mentions: string[];
  /** A copy of a message from another chat. Who wrote the original isn't carried across. */
  forwarded: boolean;
  /** The first link's preview. Arrives a moment after the message (a `link_preview` event). */
  linkPreview: D1LinkPreview | null;
  /** The verse card for the first Bible reference in the text (found by the server after sending). The words are fetched separately (api.passage). */
  verse?: D1VerseRef | null;
  /** DestinyAI's composed layout for this answer (V2), shown under its text. Absent when off or not composed. */
  layout?: D1ComposedLayout | null;
  deleted: boolean;
  mine: boolean;
}

/** Who has read one message ("Seen by"): for its sender, and for the group's managers. */
export interface D1ReadReceipts {
  read: { id: string; displayName: string }[];
  notYet: { id: string; displayName: string }[];
  /** People who have read receipts turned off: not shown either way. */
  hidden: number;
}

/**
 * How far everyone has read my messages in one group: each of mine from `from`
 * to `to` (message ids) has been read by everyone who was there and shares
 * read receipts. Never says who.
 */
export interface D1ReadMark {
  from: number;
  to: number;
}

export interface D1MessagePage {
  messages: D1Message[];
  /** Null: nothing read by everyone yet, or my read receipts are off. Not sent with older pages or media. */
  readMark?: D1ReadMark | null;
  /** Pass as `before` to load older messages. Null when there are no more. */
  nextBefore: number | null;
}

/** GET /deletions: what to take off a phone that missed the live events. */
export interface D1Deletions {
  deleted: { id: number; groupId: string }[];
  /** Ask from here next time. */
  until: string;
  /** There are more: ask again from `until` now. */
  more: boolean;
}

/** A message found by search. Only ever from groups the caller is in, since they joined. */
export interface D1MessageHit {
  id: number;
  groupId: string;
  groupName: string;
  communityName: string;
  sender: { id: string; displayName: string } | null;
  body: string;
  createdAt: string;
  mine: boolean;
}

export interface D1DirectoryEntry {
  id: string;
  displayName: string;
  isAdult: boolean;
}

export interface D1UploadTicket {
  attachmentId: string;
  /** PUT the file here (Supabase signed upload URL), then post the message. */
  uploadUrl: string;
  token: string;
  path: string;
}

/** Realtime events on `d1-group:<id>` and `d1-member:<id>` (Broadcast). */
export type D1RealtimeEvent =
  | { event: "message"; payload: { id: number; groupId: string; sender: { id: string; displayName: string }; body: string | null; replyTo: number | null; attachmentId: string | null; content: D1MessageContent | null; mentions: string[]; forwarded?: boolean; createdAt: string } }
  | { event: "message_deleted"; payload: { id: number; groupId: string } }
  | { event: "message_edited"; payload: { id: number; groupId: string; body: string; editedAt: string; mentions: string[] } }
  | { event: "reaction"; payload: { messageId: number; groupId: string; memberId: string; emoji: string; added: boolean } }
  | { event: "poll_vote"; payload: { messageId: number; groupId: string; votes: D1PollTally[]; totalVoters: number } }
  /** A message's verse card was found, changed or removed. */
  | { event: "verse_card"; payload: { id: number; groupId: string; verse: D1VerseRef | null } }
  /** Someone asked to join a group (or a request was answered or withdrawn): leaders re-fetch the list. */
  | { event: "join_requests_changed"; payload: { groupId: string } }
  /** Someone tapped (or untapped) "I prayed": the new count. Never who. */
  | { event: "prayer_tap"; payload: { messageId: number; groupId: string; count: number } }
  /** A prayer request was marked answered by the person who asked. */
  | { event: "prayer_answered"; payload: { messageId: number; groupId: string; answeredAt: string; update: string | null } }
  /** A poll stopped taking votes (its deadline passed, or it was closed by hand). */
  | { event: "poll_closed"; payload: { messageId: number; groupId: string; closedAt: string } }
  | { event: "members_changed"; payload: { groupId: string } }
  /** A message's link preview is ready (or was removed by an edit). */
  | { event: "link_preview"; payload: { id: number; groupId: string; preview: D1LinkPreview | null } }
  /** Someone is writing a message (sent every few seconds while they type; show it briefly). */
  | { event: "typing"; payload: { groupId: string; memberId: string; name: string } }
  /** DestinyAI is working on an answer: what it's doing ("Checking the calendar"), or null to clear. Live only, never stored. */
  | { event: "assistant_status"; payload: { groupId: string; label: string | null } }
  /** DestinyAI's answer so far (the whole text, not a fragment). Live only; the finished message replaces it. */
  | { event: "assistant_delta"; payload: { groupId: string; text: string } }
  /** Everyone has now read my messages up to here. Only on my own `d1-member:<id>` topic. */
  | { event: "read_mark"; payload: { groupId: string } & D1ReadMark }
  /** Something was pinned or unpinned: re-fetch the group (it carries the pins). */
  | { event: "pins_changed"; payload: { groupId: string } }
  | { event: "group_state"; payload: { groupId: string; state: D1GroupState; reason: string | null } }
  /** Renamed, re-described or a new icon: re-fetch the group and the chat list. */
  | { event: "group_updated"; payload: { groupId: string } }
  | { event: "group_joined"; payload: { groupId: string } }
  | { event: "group_left"; payload: { groupId: string } }
  | { event: "community_left"; payload: { communityId: string } }
  | { event: "blocks_changed"; payload: { memberId: string; blocked: boolean } };

/** GDPR right of access: everything Destiny One holds about the caller. */
export interface D1Export {
  exportedAt: string;
  profile: {
    id: string;
    displayName: string;
    status: D1MemberStatus;
    roles: D1LeaderRole[];
    isAdult: boolean;
    /** The date they turn (or turned) 18, as set by staff. The full date of birth is never stored. */
    adultOn: string | null;
    /** From their access request: the 18th birthday worked out from the date of birth they gave. */
    declaredAdultOn: string | null;
    requestNote: string | null;
    requestSubmittedAt: string | null;
    verifiedAt: string | null;
    verification: "invite" | "admin" | "churchsuite" | null;
    /** A short-lived link to their profile picture, if they set one. */
    profilePictureUrl: string | null;
    createdAt: string;
  };
  consents: (D1Consent & { acceptedAt: string })[];
  communities: { id: string; name: string; role: D1MembershipRole; joinedAt: string }[];
  groups: { id: string; name: string; role: D1MembershipRole; joinedAt: string; leftAt: string | null }[];
  messages: { id: number; groupId: string; body: string | null; createdAt: string; deletedAt: string | null }[];
  /** Files they sent (photos and PDFs), each with a short-lived download link. */
  attachments: { id: string; groupId: string; mimeType: string; sizeBytes: number | null; createdAt: string; url: string | null }[];
  reactions: { messageId: number; emoji: string; createdAt: string }[];
  blocked: { id: string; displayName: string; since: string }[];
  reports: { id: number; reason: string; createdAt: string; status: string }[];
  /** What they sent through "Report a problem" and "Send feedback". */
  feedback: { id: string; kind: D1FeedbackKind; body: string; createdAt: string; status: D1FeedbackStatus }[];
  /** Their answers to church events (kept until 30 days after each event). Optional: older servers leave it out. */
  eventRsvps?: { event: string; startsAt: string; status: D1RsvpStatus; answeredAt: string }[];
}

// ── Feedback ────────────────────────────────────────────────────────────────

/** "problem": something isn't working. "idea": a suggestion or other feedback. */
export type D1FeedbackKind = "problem" | "idea";
export type D1FeedbackStatus = "new" | "done";

/** POST /feedback. Everything but kind and body is filled in by the app, for staff fixing a problem. */
export interface D1FeedbackInput {
  kind: D1FeedbackKind;
  body: string;
  appVersion?: string;
  platform?: string;
  osVersion?: string;
  device?: string;
  /** The last error the app sent to crash reporting, so staff can match the two. */
  errorId?: string;
}

// ── Church tab, 0.23 ────────────────────────────────────────────────────────

/** A sermon video (the whole service on YouTube), in the library. */
export interface D1LibraryVideo extends D1Sermon {
  /** The series it's part of ("Jonah"), worked out from the titles. */
  series: string | null;
  /** The podcast episode of the same sermon, when we're sure of the match. */
  episodeId: string | null;
}

/** A podcast episode: the sermon on its own, as audio. */
export interface D1Episode {
  id: string;
  title: string;
  speaker: string | null;
  audioUrl: string;
  imageUrl: string | null;
  publishedAt: string;
  durationSeconds: number;
  series: string | null;
  /** The video of the same service, when we're sure of the match. */
  videoId: string | null;
}

export interface D1Library {
  /** Newest first. Empty when YouTube couldn't be reached. */
  videos: D1LibraryVideo[];
  /** Newest first. Empty when the podcast couldn't be reached. */
  episodes: D1Episode[];
}

/** One date I'm on the rota, with or without a checklist. */
export interface D1ServingDate {
  /** YYYY-MM-DD in Europe/London. */
  date: string;
  startsAt: string;
  team: string;
  role: string | null;
}

/** A stretch of days I've said I can't serve. Both ends included. */
export interface D1Away {
  id: number;
  /** YYYY-MM-DD */
  from: string;
  /** YYYY-MM-DD */
  to: string;
  note: string | null;
}

export interface D1MyServing {
  /** My rota dates for the next six months, soonest first. null when ChurchSuite couldn't be read. */
  dates: D1ServingDate[] | null;
  /** My dates away that aren't over yet, soonest first. null when ChurchSuite couldn't be read. */
  away: D1Away[] | null;
  /** Whether dates away can be saved from here: needs ChurchSuite's `rotas.write`. */
  canSaveAway: boolean;
}

export interface D1AwayInput {
  /** YYYY-MM-DD */
  from: string;
  /** YYYY-MM-DD, the same day for one day. */
  to: string;
  note?: string;
}

export interface D1AwayResult {
  away: D1Away;
  /** Days in it I'm already on the rota for. Saving doesn't take me off them. */
  clashes: D1ServingDate[];
}

export type D1GroupTime = "daytime" | "evening";

/** A ChurchSuite small group ("Connect Group"). Not a chat. */
export interface D1ConnectGroup {
  id: number;
  name: string;
  description: string | null;
  /** "Mondays, 7:00pm", as much of it as ChurchSuite knows. null when it knows neither. */
  when: string | null;
  timeOfDay: D1GroupTime | null;
  /** Where, roughly. Never a street address: those are for people in the group. */
  area: string | null;
  online: boolean;
  people: number | null;
  /** Only when the group has a limit in ChurchSuite. */
  spaces: number | null;
  full: boolean;
  /** Taking people through sign-up right now. */
  open: boolean;
  imageUrl: string | null;
  /** My place in it: in it, or waiting for the leader to say yes. */
  mine: "active" | "pending" | null;
}

export interface D1ConnectGroups {
  groups: D1ConnectGroup[];
  /** false when we couldn't check which groups are mine. */
  mineKnown: boolean;
}

/** Extra details for one group. */
export interface D1ConnectGroupDetail extends D1ConnectGroup {
  /** First names. Empty when unknown. */
  leaders: string[];
  /** Only for people in the group. */
  address: string | null;
  /**
   * The group's own chat, for people in the group. "in": I'm in it. "join": I
   * can join it now. "ask": a leader has to add me. null when there's no chat.
   */
  chat?: { state: "in" | "join"; groupId: string; name: string } | { state: "ask" } | null;
}

export interface D1EventTicket {
  id: number;
  name: string;
  description: string | null;
  /** In pence. 0 is free. */
  price: number;
  /** null when there's no limit. */
  remaining: number | null;
  payOnArrival: boolean;
  /** When this ticket stops being sold. */
  closesAt: string | null;
}

export interface D1EventTickets {
  /** ChurchSuite's own page for signing up and paying. null when there's no sign-up. */
  url: string | null;
  tickets: D1EventTicket[];
  /** I'm already signed up. */
  signedUp: boolean;
}

export interface D1TeamPerson {
  id: string;
  name: string;
  role: string;
  photoUrl: string | null;
  bio: string | null;
}

export interface D1Ministry {
  id: string;
  title: string;
  who: string;
  summary: string;
  when: string | null;
  imageUrl: string | null;
  ledBy: string | null;
}

export interface D1Course {
  id: string;
  title: string;
  summary: string;
  /** The website's page about it. */
  webUrl: string;
  /** ChurchSuite's sign-up for the next date, or null when none is open. */
  signupUrl: string | null;
}

/** Things about the church that rarely change. */
export interface D1ChurchInfo {
  venue: string;
  street: string;
  address: string;
  phone: string;
  email: string;
  /** Sunday morning, in order. */
  sunday: { time: string; label: string }[];
  goodToKnow: string[];
  ministries: D1Ministry[];
  team: D1TeamPerson[];
  courses: D1Course[];
  /** Which ChurchSuite form each button opens. */
  forms: Record<D1FormKind, string>;
  /** Pictures for the Church tab's cards. */
  photos: { sunday: string; groups: string };
}

/**
 * The church's own ChurchSuite forms, the same ones the website uses. The server
 * sends these in church-info, so a form can be swapped without an app release;
 * the app falls back to this copy when it hasn't loaded.
 */
export const D1_FORMS = {
  baptism: "https://destinytees.churchsuite.com/forms/sdxbpkle",
  dedication: "https://destinytees.churchsuite.com/forms/tb7deesr",
  serve: "https://destinytees.churchsuite.com/forms/cdgkeqkm",
  prayer: "https://destinytees.churchsuite.com/forms/1yctuibm",
  /** The Connect Card: the address book form would add members a second time. */
  new: "https://destinytees.churchsuite.com/forms/kw3c1oly",
  connect: "https://destinytees.churchsuite.com/forms/twuneiil",
};
export type D1FormKind = keyof typeof D1_FORMS;

/** Messages with no ChurchSuite form of their own. Each goes to the church office by email. */
export const D1_REQUEST_KINDS = ["course", "contact"] as const;
export type D1RequestKind = (typeof D1_REQUEST_KINDS)[number];
export const MAX_REQUEST_LENGTH = 1500;

export interface D1RequestInput {
  kind: D1RequestKind;
  /** What it's about: the course picked. */
  about?: string;
  message?: string;
}
