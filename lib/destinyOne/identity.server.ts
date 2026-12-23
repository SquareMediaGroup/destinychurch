// Destiny One — turning a sign-in into a member.
//
// Verification is done by Destiny's own staff, not by ChurchSuite
// (supabase/migrations/20260927_01_destiny_one_admin.sql). After a sign-in:
//
//   1. Already a member            → as they are.
//   2. An open invite for the email → active, with the name / adult status /
//                                     roles / communities the admin set. The
//                                     email one-time code already proved they
//                                     own the address.
//   3. Sign in with ChurchSuite     → linked to the ChurchSuite contact or
//                                     child it signed in as, and (per
//                                     CHURCHSUITE_AUTO_APPROVE, default all)
//                                     active if that record is active.
//   4. Anyone else                  → pending. They fill in an access request
//                                     (or are told it's invite-only), and a
//                                     Destiny One Admin approves them.
//
// ChurchSuite is never required, and its being down never blocks or
// downgrades anyone.

import "server-only";
import { UNDER_MINIMUM_AGE_MESSAGE, adultOnFromDateOfBirth, isAdult, isUnderMinimumAge, todayInLondon, type D1AccessRequest } from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import { type CsPerson } from "@/lib/destinyOne/churchsuite";
import {
  ChurchSuiteUnavailable,
  autoApprovePolicy,
  churchSuiteConfigured,
  getChild,
  getContact,
} from "@/lib/destinyOne/churchsuite.server";
import { AVATAR_BUCKET, MEMBER_COLUMNS, loadMemberByAuthUser, type AuthUser, type MemberRow } from "@/lib/destinyOne/auth.server";
import { OneError } from "@/lib/destinyOne/http";
import { getSettings } from "@/lib/destinyOne/settings.server";
import { recordNotification } from "@/lib/notify.server";

/** Shown to staff until the person submits their access request. */
const UNNAMED = "New sign-in";

export interface SignInHint {
  /** From Sign in with ChurchSuite (OIDC claims): the record(s) behind the login. */
  contactId: number | null;
  childId: number | null;
  /** Only staff/leaders with a ChurchSuite user login have one. */
  churchsuiteUserId: number | null;
  /** From the claims, used when the API can't be reached to read the record. */
  name: string | null;
}

async function load(memberId: string): Promise<MemberRow> {
  const { data, error } = await createServiceClient()
    .from("d1_members")
    .select(MEMBER_COLUMNS)
    .eq("id", memberId)
    .single();
  if (error || !data) throw new OneError("unavailable", "Something went wrong. Please try again.");
  return data as MemberRow;
}

async function createPending(authUserId: string): Promise<MemberRow> {
  const { data, error } = await createServiceClient()
    .from("d1_members")
    .insert({ auth_user_id: authUserId, display_name: UNNAMED, status: "pending" })
    .select(MEMBER_COLUMNS)
    .single();
  if (error || !data) {
    // Two sign-ins racing: the other one created it.
    const existing = await loadMemberByAuthUser(authUserId);
    if (existing) return existing;
    throw new OneError("unavailable", "Something went wrong. Please try again.");
  }
  return data as MemberRow;
}

/** An open invite for this email, accepted. Null if there isn't one. */
async function acceptInvite(user: AuthUser): Promise<MemberRow | null> {
  if (!user.email) return null;
  const { data, error } = await createServiceClient().rpc("d1_accept_invite", {
    p_auth_user: user.id,
    p_email: user.email,
  });
  if (error) {
    // e.g. the database refusing an account with a phone number on it.
    console.error("⚠️ Destiny One invite could not be accepted:", error.message);
    return null;
  }
  if (!data) return null;
  const member = await load(data as string);
  if (member.status === "pending" && member.request_submitted_at) {
    // A leader's invite: they're now waiting in the Requests queue.
    await recordNotification({
      section: "destiny_one",
      kind: "d1_access_request",
      entityId: member.id,
      entityLabel: member.display_name,
      summary: `${member.display_name} signed in from a leader's invite and is waiting for approval`,
      href: "/admin/destiny-one/requests",
      roles: ["destiny_one_admin"],
    });
  }
  return member;
}

/**
 * Sign in with ChurchSuite: record which ChurchSuite person this account is
 * and, depending on CHURCHSUITE_AUTO_APPROVE, make them active from it.
 *
 * The link is recorded even when the member stays pending (approval off, an
 * under-18 with "adults" approval, an archived record, or ChurchSuite's API
 * not answering), so staff approving the request can see who it is and the
 * next sign-in doesn't land somewhere else.
 */
async function linkFromChurchSuite(existing: MemberRow | null, authUserId: string, hint: SignInHint): Promise<MemberRow | null> {
  const supabase = createServiceClient();
  const ids = {
    churchsuite_contact_id: hint.contactId,
    churchsuite_child_id: hint.contactId ? null : hint.childId,
    churchsuite_user_id: hint.churchsuiteUserId,
  };

  // Someone else already holds this record: leave it for staff, never guess.
  const filters = [
    ids.churchsuite_contact_id ? `churchsuite_contact_id.eq.${ids.churchsuite_contact_id}` : null,
    ids.churchsuite_child_id ? `churchsuite_child_id.eq.${ids.churchsuite_child_id}` : null,
    ids.churchsuite_user_id ? `churchsuite_user_id.eq.${ids.churchsuite_user_id}` : null,
  ].filter(Boolean);
  if (!filters.length) return null;
  const { data: clash } = await supabase
    .from("d1_members")
    .select("id")
    .or(filters.join(","))
    .neq("id", existing?.id ?? "00000000-0000-0000-0000-000000000000")
    .limit(1);
  if ((clash ?? []).length) {
    console.warn("⚠️ ChurchSuite record already linked to another Destiny One account; leaving for staff.");
    return null;
  }

  let person: CsPerson | null = null;
  if (churchSuiteConfigured()) {
    try {
      person = ids.churchsuite_contact_id
        ? await getContact(ids.churchsuite_contact_id)
        : ids.churchsuite_child_id
          ? await getChild(ids.churchsuite_child_id)
          : null;
    } catch (err) {
      if (!(err instanceof ChurchSuiteUnavailable)) throw err;
    }
  }

  const policy = autoApprovePolicy();
  const approve =
    person !== null &&
    person.status === "active" &&
    (policy === "all" || (policy === "adults" && isAdult(person.adultOn)));

  const name = person?.displayName ?? hint.name;
  // A name the member changed themselves is theirs; ChurchSuite doesn't overwrite it.
  const fields: Record<string, unknown> = {
    ...ids,
    ...(name && !existing?.name_edited_at ? { display_name: name.slice(0, 120) } : {}),
    ...(person ? { adult_on: person.adultOn, last_synced_at: new Date().toISOString() } : {}),
    ...(approve ? { status: "active", verified_at: new Date().toISOString(), verification_source: "churchsuite" } : {}),
  };
  const result = existing
    ? await supabase.from("d1_members").update(fields).eq("id", existing.id).select(MEMBER_COLUMNS).single()
    : await supabase
        .from("d1_members")
        .insert({ auth_user_id: authUserId, display_name: UNNAMED, status: "pending", ...fields })
        .select(MEMBER_COLUMNS)
        .single();
  if (result.error) {
    console.error("⚠️ Destiny One ChurchSuite link refused:", result.error.message);
    return null;
  }
  return result.data as MemberRow;
}

/**
 * Called after every sign-in (POST /auth/link, and the ChurchSuite callback).
 * Idempotent.
 */
export async function onboardMember(user: AuthUser, hint?: SignInHint): Promise<MemberRow> {
  const existing = await loadMemberByAuthUser(user.id);
  if (existing && existing.status !== "pending") {
    // A member who used to sign in by email, now through ChurchSuite: remember
    // which record they are, so the next sign-in finds this account by id.
    if (hint && existing.status === "active" && !existing.churchsuite_contact_id && !existing.churchsuite_child_id) {
      const { error } = await createServiceClient()
        .from("d1_members")
        .update({
          churchsuite_contact_id: hint.contactId,
          churchsuite_child_id: hint.contactId ? null : hint.childId,
          churchsuite_user_id: existing.churchsuite_user_id ?? hint.churchsuiteUserId,
        })
        .eq("id", existing.id);
      if (error) console.warn("⚠️ Destiny One: couldn't record ChurchSuite link:", error.message);
    }
    return existing;
  }

  const invited = await acceptInvite(user);
  if (invited) return invited;

  if (hint && !user.phone) {
    const linked = await linkFromChurchSuite(existing, user.id, hint);
    if (linked) return linked;
  }

  return existing ?? createPending(user.id);
}

/**
 * The access request form (POST /me/access-request). Records what the person
 * says about themselves for a Destiny One Admin to review. The date of birth
 * is kept only as `declared_adult_on`, which no rule ever reads — only the
 * admin's decision on approval counts.
 */
export async function submitAccessRequest(member: MemberRow, input: D1AccessRequest): Promise<MemberRow> {
  if (member.status !== "pending") {
    throw new OneError("invalid", "This account doesn't need an access request.");
  }
  const settings = await getSettings();
  if (!settings.allowAccessRequests) {
    throw new OneError(
      "forbidden",
      "Destiny One is invite-only at the moment. Ask your team leader or the church office for an invite.",
    );
  }

  if (input.dateOfBirth && isUnderMinimumAge(input.dateOfBirth, todayInLondon())) {
    throw new OneError("invalid", UNDER_MINIMUM_AGE_MESSAGE);
  }

  const first = !member.request_submitted_at;
  const { data, error } = await createServiceClient()
    .from("d1_members")
    .update({
      display_name: input.name,
      declared_adult_on: adultOnFromDateOfBirth(input.dateOfBirth),
      request_note: input.note?.trim() || null,
      request_submitted_at: new Date().toISOString(),
    })
    .eq("id", member.id)
    .select(MEMBER_COLUMNS)
    .single();
  if (error || !data) throw new OneError("unavailable", "Something went wrong. Please try again.");

  if (first) {
    await recordNotification({
      section: "destiny_one",
      kind: "d1_access_request",
      entityId: member.id,
      entityLabel: input.name,
      summary: `${input.name} asked to join Destiny One`,
      href: "/admin/destiny-one/requests",
      roles: ["destiny_one_admin"],
    });
  }
  return data as MemberRow;
}

/**
 * Nightly refresh (destiny-one-sync cron) — ONLY for members who were verified
 * by ChurchSuite in the first place. Staff-verified members are never touched
 * by ChurchSuite, even if staff linked a record for reference. Never throws on
 * an outage.
 */
export async function resyncMember(member: MemberRow): Promise<"unchanged" | "updated" | "gone" | "skipped"> {
  if (member.verification_source !== "churchsuite" || member.status !== "active") return "skipped";
  if (!churchSuiteConfigured()) return "skipped";
  if (!member.churchsuite_contact_id && !member.churchsuite_child_id) return "skipped";

  let person: CsPerson | null;
  try {
    person = member.churchsuite_contact_id
      ? await getContact(member.churchsuite_contact_id)
      : member.churchsuite_child_id
        ? await getChild(member.churchsuite_child_id)
        : null;
  } catch (err) {
    if (err instanceof ChurchSuiteUnavailable) return "skipped";
    throw err;
  }

  const supabase = createServiceClient();
  if (!person || person.status !== "active") {
    // Gone from ChurchSuite: back to pending for staff to look at. Their
    // groups re-evaluate and pause if they were one of the two adults.
    await supabase
      .from("d1_members")
      .update({ status: "pending", last_synced_at: new Date().toISOString() })
      .eq("id", member.id);
    return "gone";
  }

  // A name the member changed themselves is theirs; ChurchSuite doesn't overwrite it.
  const syncName = !member.name_edited_at;
  const changed = (syncName && person.displayName !== member.display_name) || person.adultOn !== member.adult_on;
  const { error } = await supabase
    .from("d1_members")
    .update({
      ...(syncName ? { display_name: person.displayName } : {}),
      adult_on: person.adultOn,
      last_synced_at: new Date().toISOString(),
    })
    .eq("id", member.id);
  if (error) {
    console.error(`⚠️ Destiny One resync refused for ${member.id}:`, error.message);
    return "skipped";
  }
  return changed ? "updated" : "unchanged";
}

/**
 * GDPR erasure (d1_erase_member) plus the profile picture file, which lives in
 * Storage where SQL can't reach it. Returns the database error, if any, for
 * the caller to map (fromDbError / dbFailure).
 */
export async function eraseMember(memberId: string): Promise<{ code?: string; message: string } | null> {
  const supabase = createServiceClient();
  const { data: row } = await supabase.from("d1_members").select("avatar_url").eq("id", memberId).maybeSingle();

  const { error } = await supabase.rpc("d1_erase_member", { p_member: memberId });
  if (error) return error;

  const avatar = row?.avatar_url as string | null | undefined;
  if (avatar) {
    const { error: removeError } = await supabase.storage.from(AVATAR_BUCKET).remove([avatar]);
    if (removeError) console.error("⚠️ Destiny One erase: avatar file removal failed:", removeError.message);
  }
  return null;
}

/**
 * True when this sign-in is also a website admin's or a staff member's. The
 * same auth user serves both, and deleting it would take their admin roles and
 * portal login with it (admin_roles cascades), so erasing someone's Destiny One
 * data must leave it alone. Null when it can't be checked: delete nothing.
 */
export async function hasWebsiteAccess(authUserId: string): Promise<boolean | null> {
  const supabase = createServiceClient();
  const [admin, staff] = await Promise.all([
    supabase.from("admin_roles").select("auth_user_id").eq("auth_user_id", authUserId).maybeSingle(),
    supabase.from("hr_staff").select("id").eq("auth_user_id", authUserId).maybeSingle(),
  ]);
  if (admin.error || staff.error) return null;
  return Boolean(admin.data || staff.data);
}

/**
 * Detaches an erased member from a sign-in that is being kept. Deleting the
 * auth user normally does this (ON DELETE SET NULL); without it, signing in to
 * Destiny One again would find "deleted" instead of starting afresh.
 */
export async function detachSignIn(memberId: string): Promise<void> {
  const { error } = await createServiceClient().from("d1_members").update({ auth_user_id: null }).eq("id", memberId);
  if (error) console.error("⚠️ Destiny One: erased member could not be detached from its sign-in:", error.message);
}
