// Destiny One — request body schemas for /api/app/v1/one/*.
//
// Length limits match the CHECK constraints in the migration, so a request the
// API accepts is one the database will too (short of a rule violation, which
// the database reports in its own words).

import { z } from "zod";
import { MAX_ATTACHMENT_BYTES, MAX_FEEDBACK_LENGTH, MAX_MESSAGE_LENGTH, MAX_POLL_OPTIONS, MAX_POLL_OPTION_LENGTH, MAX_POLL_QUESTION_LENGTH, MAX_DISCOVER_AREA, MAX_DISCOVER_BLURB, MAX_JOIN_NOTE_LENGTH, MAX_PRAYER_LENGTH, MAX_PRAYER_UPDATE_LENGTH, MIN_POLL_OPTIONS, D1_REQUEST_KINDS, MAX_REQUEST_LENGTH, UPLOAD_MIME_TYPES, VOICE_MIME_TYPE, MAX_VOICE_MS, MAX_VIDEO_BYTES, MAX_VIDEO_MS, isVideoMime } from "@destiny/shared";

const uuid = z.string().uuid("That id isn't valid.").transform((s) => s.toLowerCase());
const name = z.string().trim().min(1, "A name is required.").max(80, "Names can be up to 80 characters.");
/** What a chat is for. null unlinks it; left out changes nothing. */
const groupLink = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("ministry"), id: uuid }),
    z.object({ kind: z.literal("connect"), id: z.number().int().positive().max(2_147_483_647) }),
  ])
  .nullable()
  .optional();
const optionalText = (max: number) => z.string().trim().max(max).optional().nullable();

export const consentsSchema = z.object({
  consents: z
    .array(
      z.object({
        document: z.enum(["privacy", "terms", "chat_review_notice"]),
        version: z.string().trim().min(1).max(40),
      }),
    )
    .min(1)
    .max(10),
});

export const updateNameSchema = z.object({
  firstName: name,
  lastName: name,
});

export const settingsSchema = z.object({
  readReceipts: z.boolean().optional(),
  prayerSummary: z.boolean().optional(),
});

export const accessRequestSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name.").max(120),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth should look like 2008-05-17.")
    .optional(),
  note: z.string().trim().max(500).optional(),
});

export const deleteAccountSchema = z.object({
  confirm: z.literal("DELETE", { error: 'Send { "confirm": "DELETE" } to delete your account.' }),
});

export const emailChangeSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email("That doesn't look like an email address."),
});

export const emailChangeConfirmSchema = z.object({
  ticket: z.string().min(1).max(1000),
  code: z.string().trim().regex(/^\d{6}$/, "The code is 6 digits."),
});

export const passwordChangeSchema = z.object({
  password: z.string().min(1).max(200),
  current: z.string().max(200).optional(),
});

export const pushTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/, "That isn't an Expo push token."),
  platform: z.enum(["ios", "android"]),
});

export const pushTokenDeleteSchema = z
  .object({ token: z.string().trim().min(10).max(300).optional(), everywhere: z.boolean().optional() })
  .refine((v) => Boolean(v.token) || v.everywhere === true, "Say which token to remove.");

export const pushTokenReleaseSchema = z.object({ token: z.string().trim().min(10).max(300), memberId: uuid });

export const createCommunitySchema = z.object({
  name,
  description: optionalText(500),
});

export const membersSchema = z.object({
  memberIds: z.array(uuid).min(1, "Choose at least one person.").max(200),
  role: z.enum(["admin", "member"]).default("member"),
});

/** Omit memberId to remove yourself (leave). */
export const removeMemberSchema = z.object({ memberId: uuid.optional() });

export const createGroupSchema = z.object({
  name,
  /** Sent by apps before 0.23.1, which don't know about links. */
  department: optionalText(80),
  link: groupLink,
  description: optionalText(500),
  memberIds: z.array(uuid).max(500),
});

export const updateGroupSchema = z
  .object({
    name: name.optional(),
    /** Sent by apps before 0.23.1, which don't know about links. */
    department: optionalText(80),
    link: groupLink,
    description: optionalText(500),
    archived: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to change.");

export const pollDraftSchema = z.object({
  question: z.string().trim().min(1, "Add a question.").max(MAX_POLL_QUESTION_LENGTH),
  options: z
    .array(z.string().trim().min(1).max(MAX_POLL_OPTION_LENGTH))
    .min(MIN_POLL_OPTIONS, `Add at least ${MIN_POLL_OPTIONS} options.`)
    .max(MAX_POLL_OPTIONS, `Polls can have up to ${MAX_POLL_OPTIONS} options.`),
  allowMultiple: z.boolean(),
  /** When voting stops (ISO, with a time zone). Omitted for no deadline. */
  closesAt: z.string().datetime({ offset: true }).optional().nullable(),
  /** Pin DestinyAI's result when the poll closes. */
  pinResult: z.boolean().optional(),
});

export const eventRefSchema = z.object({
  seriesKey: z.string().trim().min(1).max(80),
  slug: z.string().trim().min(1).max(200),
});

// An answer to an event: the occurrence is the series' next one, named by its start time.
export const rsvpSchema = eventRefSchema.extend({
  startsAt: z.string().datetime({ offset: true }),
  status: z.enum(["going", "maybe"]).nullable(),
});

/** A prayer request: short text. It is sent as its own message, with nothing else attached. */
export const prayerDraftSchema = z.object({
  text: z.string().trim().min(1, "Write what you'd like prayer for.").max(MAX_PRAYER_LENGTH, `Prayer requests can be up to ${MAX_PRAYER_LENGTH} characters.`),
});

export const joinRequestSchema = z.object({
  note: z.string().trim().max(MAX_JOIN_NOTE_LENGTH, `Notes can be up to ${MAX_JOIN_NOTE_LENGTH} characters.`).optional().nullable(),
});

export const decideJoinSchema = z.object({ approve: z.boolean() });

export const discoverSettingsSchema = z.object({
  on: z.boolean(),
  blurb: z.string().trim().max(MAX_DISCOVER_BLURB, `The description can be up to ${MAX_DISCOVER_BLURB} characters.`).optional().nullable(),
  meetingDay: z.number().int().min(1).max(7).optional().nullable(),
  meetingArea: z.string().trim().max(MAX_DISCOVER_AREA, `The area can be up to ${MAX_DISCOVER_AREA} characters.`).optional().nullable(),
});

export const adminU18Schema = z.object({ suitable: z.boolean() });

export const answerPrayerSchema = z.object({
  update: z.string().trim().max(MAX_PRAYER_UPDATE_LENGTH, `Updates can be up to ${MAX_PRAYER_UPDATE_LENGTH} characters.`).optional().nullable(),
});

export const sendMessageSchema = z
  .object({
    /** The same on every try of one message (d1_post_message_once). Older app versions don't send it. */
    clientId: uuid.optional(),
    body: z.string().max(MAX_MESSAGE_LENGTH, `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`).optional(),
    replyTo: z.number().int().positive().optional(),
    attachmentId: uuid.optional(),
    poll: pollDraftSchema.optional(),
    event: eventRefSchema.optional(),
    prayer: prayerDraftSchema.optional(),
    mentions: z.array(uuid).max(50).optional(),
  })
  .refine(
    (v) => Boolean(v.body?.trim()) || Boolean(v.attachmentId) || Boolean(v.poll) || Boolean(v.event) || Boolean(v.prayer),
    "A message can't be empty.",
  )
  .refine((v) => !v.prayer || (!v.body?.trim() && !v.attachmentId && !v.poll && !v.event), "A prayer request is sent on its own.");

/** A message to send later. Same content as sendMessageSchema, plus when. Voice notes and videos can't be scheduled. */
export const scheduleMessageSchema = z
  .object({
    runAt: z.string().datetime({ offset: true }),
    body: z.string().max(MAX_MESSAGE_LENGTH, `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`).optional().nullable(),
    attachmentId: uuid.optional().nullable(),
    poll: pollDraftSchema.optional().nullable(),
    event: eventRefSchema.optional().nullable(),
    mentions: z.array(uuid).max(50).optional().nullable(),
  })
  .refine(
    (v) => Boolean(v.body?.trim()) || Boolean(v.attachmentId) || Boolean(v.poll) || Boolean(v.event),
    "A message can't be empty.",
  );

/** What can change on a scheduled message that hasn't gone out: when, the text, or the poll. */
export const updateScheduledSchema = z
  .object({
    runAt: z.string().datetime({ offset: true }).optional(),
    body: z.string().max(MAX_MESSAGE_LENGTH, `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`).optional().nullable(),
    poll: pollDraftSchema.optional().nullable(),
    mentions: z.array(uuid).max(50).optional().nullable(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to change.");

export const editMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "A message can't be edited to say nothing. Delete it instead.")
    .max(MAX_MESSAGE_LENGTH, `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`),
  mentions: z.array(uuid).max(50).optional(),
});

export const forwardSchema = z.object({
  groupIds: z.array(uuid).min(1, "Choose a chat to forward to.").max(5, "Forward to up to 5 chats at a time."),
});

export const voteSchema = z.object({
  optionIds: z.array(z.string().trim().min(1).max(40)).max(20),
});

export const readSchema = z.object({ messageId: z.number().int().positive() });

export const muteSchema = z.object({
  until: z.string().datetime({ offset: true }).nullable(),
});

export const archiveSchema = z.object({
  archived: z.boolean(),
});

export const lockSchema = z.object({
  locked: z.boolean(),
});

export const reportSchema = z.object({
  reason: z.string().trim().min(1, "Please say what's wrong.").max(1000),
});

export const reactionSchema = z.object({
  // Reactions are user content (like message text), capped short so they stay
  // a reaction rather than a second message channel.
  emoji: z.string().trim().min(1).max(16),
});

export const uploadSchema = z
  .object({
    mimeType: z.enum(UPLOAD_MIME_TYPES),
    sizeBytes: z.number().int().positive(),
    durationMs: z.number().int().positive().max(MAX_VOICE_MS, "Voice messages can be up to 5 minutes.").optional(),
  })
  .refine((v) => v.mimeType !== VOICE_MIME_TYPE || v.durationMs !== undefined, "A voice message needs its length.")
  .refine((v) => isVideoMime(v.mimeType) || v.sizeBytes <= MAX_ATTACHMENT_BYTES, "Files can be up to 20 MB.")
  .refine((v) => !isVideoMime(v.mimeType) || v.sizeBytes <= MAX_VIDEO_BYTES, "Videos can be up to 150 MB.")
  .refine((v) => !isVideoMime(v.mimeType) || (v.durationMs !== undefined && v.durationMs <= MAX_VIDEO_MS), "Videos can be up to 3 minutes.");

export const exchangeSchema = z.object({
  code: z.string().min(20).max(4000),
  verifier: z.string().min(43).max(128),
});

// ── Admin (safeguarding) ──

const dob = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Dates should look like 2008-05-17.");
const leaderRoles = z.array(z.enum(["admin", "cg_leader", "senior_leader"])).max(3);

/** Staff's decision on someone's age. See adultOnForDecision. */
export const ageDecisionSchema = z.object({
  adult: z.boolean(),
  dateOfBirth: dob.optional().nullable(),
});

export const adminApproveSchema = ageDecisionSchema.extend({
  displayName: z.string().trim().min(2).max(120).optional(),
  communityIds: z.array(uuid).max(20).default([]),
});

export const adminMemberSchema = z
  .object({
    displayName: z.string().trim().min(2, "Enter their full name.").max(120).optional(),
    roles: leaderRoles.optional(),
    status: z.enum(["active", "suspended"]).optional(),
    age: ageDecisionSchema.optional(),
    /** Link (or with null, unlink) a ChurchSuite record. Super Admin only: the link decides who can sign in. */
    churchsuite: z
      .object({ kind: z.enum(["contact", "child"]), id: z.number().int().positive() })
      .nullable()
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to change.");

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("That email address doesn't look right."),
  name: z.string().trim().min(2, "Enter their full name.").max(120),
  adult: z.boolean(),
  dateOfBirth: dob.optional().nullable(),
  roles: leaderRoles.default([]),
  communityIds: z.array(uuid).max(20).default([]),
});

export const invitesSchema = z.object({ invites: z.array(inviteSchema).min(1).max(100) });

/** A group leader inviting someone from the app. Staff confirm age on approval. */
export const leaderInviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("That email address doesn't look right."),
  name: z.string().trim().min(2, "Enter their full name.").max(120),
  adult: z.boolean(),
  note: z.string().trim().max(300).optional(),
});

export const invitePatchSchema = z.object({ action: z.enum(["resend", "revoke"]) });

export const adminCommunitySchema = z.object({
  name,
  description: optionalText(500),
  adminIds: z.array(uuid).max(20).default([]),
});

export const adminCommunityPatchSchema = z
  .object({ name: name.optional(), description: optionalText(500), archived: z.boolean().optional() })
  .refine((v) => Object.keys(v).length > 0, "Nothing to change.");

export const adminRoleSchema = z.object({ memberId: uuid, role: z.enum(["admin", "member"]) });
export const adminRemoveSchema = z.object({ memberId: uuid });

export const adminGroupSchema = z.object({
  name,
  /** Sent by apps before 0.23.1, which don't know about links. */
  department: optionalText(80),
  link: groupLink,
  description: optionalText(500),
  memberIds: z.array(uuid).max(500).default([]),
  adminIds: z.array(uuid).max(20).default([]),
});

export const adminSettingsSchema = z
  .object({
    allowAccessRequests: z.boolean().optional(),
    inviteExpiryDays: z.number().int().min(1).max(365).optional(),
    minBuildIos: z.number().int().min(1).max(1_000_000).optional(),
    minBuildAndroid: z.number().int().min(1).max(1_000_000).optional(),
    // Blank clears it (back to the default copy / app back on).
    forceUpdateMessage: z.string().trim().max(500).transform((v) => v || null).nullable().optional(),
    maintenanceMessage: z.string().trim().max(500).transform((v) => v || null).nullable().optional(),
    // "0.13" (a patch number is allowed but ignored by the app). Blank turns the prompt off.
    latestVersion: z
      .string()
      .trim()
      .regex(/^(\d{1,4}\.\d{1,4}(\.\d{1,4})?)?$/, "Use a version like 0.13.")
      .transform((v) => v || null)
      .nullable()
      .optional(),
    latestVersionNotes: z.string().trim().max(1000).transform((v) => v || null).nullable().optional(),
    assistantEnabled: z.boolean().optional(),
    composedLayoutsEnabled: z.boolean().optional(),
    composedLayoutsMinorConsent: z.enum(["self", "guardian", "either"]).nullable().optional(),
    bibleId: z.number().int().min(1).max(100000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to change.");

export const adminFreezeSchema = z.object({
  frozen: z.boolean(),
  reason: z.string().trim().max(500).default(""),
});

export const adminTakedownSchema = z.object({
  reason: z.string().trim().min(3, "Say why you are removing this message.").max(500),
});

export const adminSuspendSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().min(3, "Give a short reason for the record.").max(500),
});

export const adminRestrictSchema = z.object({
  days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
  reason: z.string().trim().min(3, "Give a short reason for the record.").max(500),
});

export const adminResolveSchema = z.object({
  status: z.enum(["reviewing", "closed"]),
  resolution: z.string().trim().max(2000).optional(),
});

// Device details are optional and only ever filled in by the app; each is capped
// to its column so a bad value is dropped rather than refusing the feedback.
const detail = (max: number) => z.string().trim().max(max).optional().catch(undefined);

export const feedbackSchema = z.object({
  kind: z.enum(["problem", "idea"], { message: "Choose a problem or feedback." }),
  body: z.string().trim().min(1, "Please tell us a bit more.").max(MAX_FEEDBACK_LENGTH, `Please keep it under ${MAX_FEEDBACK_LENGTH} characters.`),
  appVersion: detail(40),
  platform: detail(20),
  osVersion: detail(40),
  device: detail(80),
  errorId: detail(64),
});

export const feedbackStatusSchema = z.object({
  status: z.enum(["new", "done"]),
});

// ── Serving-team checklists ─────────────────────────────────────────────────

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "That date isn't valid.").refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)), "That date isn't valid.");
const answer = z.string().trim().max(2000, "Please keep each answer under 2000 characters.").optional();

export const checklistSubmitSchema = z.object({
  serviceDate: isoDay,
  done: z.array(z.string().max(500)).max(300),
  counts: z.record(z.string().max(80), z.number().int("Please use whole numbers.").min(0, "Numbers can't be below 0.").max(100_000)).default({}),
  wentWell: answer,
  notWell: answer,
  improvements: answer,
  servedWith: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
});

/** Admin: a team's email list. */
export const servingTeamSchema = z.object({
  name: z.string().trim().min(1, "A team needs a name.").max(80),
  emailTo: z.array(z.string().trim().email("One of those email addresses isn't valid.").max(200)).max(20, "Up to 20 email addresses."),
});

const phase = z.object({
  name: z.string().trim().min(1, "Each part needs a name.").max(60, "Part names can be up to 60 characters."),
  items: z.array(z.string().trim().min(1).max(300, "Each task can be up to 300 characters.")).min(1, "Each part needs at least one task.").max(120),
});

/** Admin: create or edit a checklist. */
export const checklistEditSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,40}$/, "Use lower-case letters, numbers and dashes for the short name."),
  teamSlug: z.string().trim().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().trim().min(1, "A checklist needs a name.").max(80),
  sort: z.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true),
  rotaMatch: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  phases: z.array(phase).min(1, "Add at least one part, such as Before the service.").max(8),
  counts: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
});

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "That date isn't valid.").refine((d) => !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().startsWith(d), "That date isn't valid.");

/** Dates away: ChurchSuite takes a note of up to 250 characters. */
export const awaySchema = z
  .object({ from: day, to: day, note: z.string().trim().max(250, "Please keep the note under 250 characters.").optional() })
  .refine((a) => a.to >= a.from, "The last day can't be before the first.");

export const requestSchema = z.object({
  kind: z.enum(D1_REQUEST_KINDS, { message: "Choose what this is about." }),
  about: z.string().trim().max(120).optional(),
  message: z.string().trim().max(MAX_REQUEST_LENGTH, `Please keep it under ${MAX_REQUEST_LENGTH} characters.`).optional(),
});

export const ministrySchema = z.object({ name });
export const ministryPatchSchema = z.object({ name: name.optional(), active: z.boolean().optional() }).refine((v) => Object.keys(v).length > 0, "Nothing to change.");
