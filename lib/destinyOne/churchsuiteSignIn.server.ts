// Destiny One — which Supabase account a "Sign in with ChurchSuite" lands in.
//
// ChurchSuite tells us WHO signed in by record id (contact_id for Address
// Book, child_id for the Children module). An email address is not an
// identity there: families share one across a parent's contact and their
// children's records, and ChurchSuite admins can edit it. So:
//
//   1. A member already linked to this ChurchSuite record → that account.
//   2. Otherwise, if the email on the record belongs to exactly this one
//      active person in ChurchSuite → the account for that email (created if
//      new). This is how members who used to sign in by email keep their
//      chats when they switch to ChurchSuite.
//   3. Otherwise (shared or missing email) → an account of its own, under a
//      placeholder address nobody can receive mail at
//      (cs-contact-123@<CHURCHSUITE_LOGIN_EMAIL_DOMAIN>). It only ever signs
//      in through ChurchSuite. A child sharing a parent's email never lands
//      in the parent's account, or the other way round.
//
// Accounts that hold more than a member's access (website admins, staff) are
// never taken over by a matching email: see isProtectedAccount.

import "server-only";
import { createServiceClient } from "@/utils/supabase/service";
import { pickByEmail } from "@/lib/destinyOne/churchsuite";
import { findPeopleByEmail, type CsIdentity } from "@/lib/destinyOne/churchsuite.server";

export function loginEmailDomain(): string {
  return (process.env.CHURCHSUITE_LOGIN_EMAIL_DOMAIN?.trim() || "members.destinytees.uk").replace(/^@/, "");
}

/** The record this sign-in stands for. Contact first: an adult with both is an adult. */
export function recordOf(identity: CsIdentity): { kind: "contact" | "child" | "user"; id: number } | null {
  if (identity.contactId) return { kind: "contact", id: identity.contactId };
  if (identity.childId) return { kind: "child", id: identity.childId };
  if (identity.userId) return { kind: "user", id: identity.userId };
  return null;
}

export function placeholderEmail(record: { kind: string; id: number }): string {
  return `cs-${record.kind}-${record.id}@${loginEmailDomain()}`;
}

export function isPlaceholderEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${loginEmailDomain().toLowerCase()}`));
}

const COLUMN = { contact: "churchsuite_contact_id", child: "churchsuite_child_id", user: "churchsuite_user_id" } as const;

/** The email of the Supabase account this ChurchSuite sign-in should use. Throws ChurchSuiteUnavailable on an outage. */
export async function accountEmailFor(identity: CsIdentity): Promise<string> {
  const record = recordOf(identity);
  if (!record) throw new Error("ChurchSuite sign-in carried no contact, child or user id.");

  const supabase = createServiceClient();

  // 1. Already linked.
  const { data: linked } = await supabase
    .from("d1_members")
    .select("auth_user_id")
    .eq(COLUMN[record.kind], record.id)
    .not("auth_user_id", "is", null)
    .maybeSingle();
  if (linked?.auth_user_id) {
    const { data } = await supabase.auth.admin.getUserById(linked.auth_user_id as string);
    if (data.user?.email) return data.user.email.toLowerCase();
  }

  // 2. The email is this person's alone.
  if (identity.email && identity.emailVerified && record.kind !== "user") {
    const pick = pickByEmail(await findPeopleByEmail(identity.email), identity.email);
    if (pick.kind === "match" && pick.person.kind === record.kind && pick.person.id === record.id) {
      return identity.email;
    }
  }

  // 3. Its own account.
  return placeholderEmail(record);
}

/**
 * True when this account must not be signed into via ChurchSuite:
 *   - it's a member already linked to a different ChurchSuite record, or
 *   - it has an admin role or a staff record and isn't already linked to THIS
 *     record. A matching email isn't enough for those accounts — they keep
 *     signing in by email (which is theirs to use) until the link exists.
 * Fails closed: a lookup error refuses.
 */
export async function isProtectedAccount(authUserId: string, identity: CsIdentity): Promise<boolean> {
  const record = recordOf(identity);
  if (!record) return true;
  const supabase = createServiceClient();
  const [admin, staff, member] = await Promise.all([
    supabase.from("admin_roles").select("auth_user_id").eq("auth_user_id", authUserId).maybeSingle(),
    supabase.from("hr_staff").select("id").eq("auth_user_id", authUserId).maybeSingle(),
    supabase
      .from("d1_members")
      .select("churchsuite_contact_id, churchsuite_child_id, churchsuite_user_id")
      .eq("auth_user_id", authUserId)
      .maybeSingle(),
  ]);
  if (admin.error || staff.error || member.error) return true;

  const m = member.data as Record<string, number | null> | null;
  const current = m?.[COLUMN[record.kind]] ?? null;
  const linkedElsewhere =
    m !== null &&
    (Object.entries(COLUMN) as [keyof typeof COLUMN, string][]).some(([kind, col]) => {
      const v = m[col];
      if (v === null || v === undefined) return false;
      if (kind === "contact") return identity.contactId !== v;
      if (kind === "child") return identity.childId !== v;
      return identity.userId !== v;
    });
  if (linkedElsewhere) return true;
  return Boolean(admin.data || staff.data) && current !== record.id;
}

/** Whether this auth user can sign in to Destiny Admin (any admin role). */
export async function isDestinyAdmin(authUserId: string): Promise<boolean> {
  const { data, error } = await createServiceClient()
    .from("admin_roles")
    .select("*")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
  if (error || !data) return false;
  return Object.entries(data as Record<string, unknown>).some(([k, v]) => k.endsWith("_admin") && v === true);
}

/**
 * The auth user behind an email, if that person can sign in to Destiny Admin.
 * admin_roles.email isn't kept in step with sign-in emails, so this checks the
 * real auth accounts of the (few) admins instead.
 */
export async function destinyAdminByEmail(email: string): Promise<string | null> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("admin_roles").select("*");
  if (error || !data) return null;
  const target = email.trim().toLowerCase();
  const admins = (data as Record<string, unknown>[]).filter((r) =>
    Object.entries(r).some(([k, v]) => k.endsWith("_admin") && v === true),
  );
  // Rows whose stored email matches first: usually the only lookup needed.
  const ordered = [...admins].sort((x, y) => Number(String(y.email ?? "").toLowerCase() === target) - Number(String(x.email ?? "").toLowerCase() === target));
  for (const row of ordered) {
    const { data: u } = await supabase.auth.admin.getUserById(row.auth_user_id as string);
    if (u.user?.email?.toLowerCase() === target) return row.auth_user_id as string;
  }
  return null;
}
