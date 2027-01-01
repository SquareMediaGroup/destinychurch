import { NextResponse } from "next/server";
import { adminCaller } from "@/lib/adminCaller.server";
import { createServiceClient } from "@/utils/supabase/service";
import { updateEmailCopies } from "@/lib/signInEmail";
import { deleteLogin, updateLoginEmail } from "@/lib/staffLogins";
import { ADMIN_ROLES, roleList, type AdminRole } from "@/lib/adminRoles";
import { readForAudit, recordAudit } from "@/lib/audit.server";

/**
 * The roles this save leaves the account with. A role the body doesn't mention
 * keeps its stored value: treating "absent" as "off" meant a save from a tab
 * opened before a new access level shipped (its form has no such checkbox)
 * silently took that level away, as would any caller sending only an email.
 */
function rolesFromBody(
  body: Record<string, unknown>,
  current: Record<string, unknown> | null,
): Record<AdminRole, boolean> {
  const roles = {} as Record<AdminRole, boolean>;
  for (const role of ADMIN_ROLES) {
    roles[role] = role in body ? body[role] === true : current?.[role] === true;
  }
  return roles;
}

async function wouldRemoveLastSuperAdmin(
  supabase: ReturnType<typeof createServiceClient>,
  authUserId: string,
  nextSuperAdmin: boolean,
): Promise<boolean> {
  if (nextSuperAdmin) return false;
  const { data: current } = await supabase
    .from("admin_roles")
    .select("super_admin")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
  if (!current?.super_admin) return false;

  const { count } = await supabase
    .from("admin_roles")
    .select("auth_user_id", { count: "exact", head: true })
    .eq("super_admin", true);
  return (count ?? 0) <= 1;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const supabase = createServiceClient();

  const before = await readForAudit("admin_roles", id, "*", "auth_user_id");
  // Without the stored row there is nothing to keep unmentioned roles from, so
  // stop rather than save a guess. (A missing row used to fail at the update.)
  if (!before) {
    return NextResponse.json(
      { error: "That admin login couldn't be loaded. Refresh the page and try again." },
      { status: 404 },
    );
  }
  const nextRoles = rolesFromBody(body, before);

  if (await wouldRemoveLastSuperAdmin(supabase, id, nextRoles.super_admin)) {
    return NextResponse.json(
      { error: "Can't remove Super Admin from the last remaining Super Admin." },
      { status: 400 },
    );
  }

  // Email is optional so role-only saves keep working. The auth login is
  // changed first: if it fails (e.g. address taken) admin_roles stays in step.
  const nextEmail = typeof body.email === "string" ? body.email.trim() : "";
  const emailChanged =
    nextEmail !== "" && nextEmail.toLowerCase() !== String(before?.email ?? "").toLowerCase();
  let signInEmailBefore: string | null = null;
  if (emailChanged) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    const { data: login } = await supabase.auth.admin.getUserById(id);
    signInEmailBefore = login?.user?.email ?? null;
    const failure = await updateLoginEmail(supabase, id, nextEmail);
    if (failure) return NextResponse.json({ error: failure.message }, { status: failure.status });
  }

  const { data, error } = await supabase
    .from("admin_roles")
    .update({
      ...nextRoles,
      ...(emailChanged ? { email: nextEmail } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("auth_user_id", id)
    .select()
    .single();

  // The app-level check above is a fast path; the DB trigger is the source
  // of truth that closes the race between two concurrent requests.
  if (error) {
    // Nothing was saved, so put the sign-in email back: alerts go to the
    // admin_roles address and the two mustn't disagree.
    if (emailChanged) {
      const undone = signInEmailBefore ? await updateLoginEmail(supabase, id, signInEmailBefore) : null;
      if (!signInEmailBefore || undone) {
        console.error(`⚠️ admin_roles.email is out of step with the sign-in email for ${id}`);
      }
    }
    const status = error.message.includes("last remaining Super Admin") ? 400 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }

  // admin_roles is saved above; this carries the address to the other copies.
  // Lower case, as Supabase stores it: the design queue's "Mine" compares them.
  if (emailChanged) {
    const from = typeof before.email === "string" ? before.email : null;
    await updateEmailCopies(supabase, id, from, nextEmail.toLowerCase());
  }

  // Spell the change out as gained/lost rather than leaving seven booleans in
  // the diff: "who gave them Super Admin" is the question this answers.
  const gained = ADMIN_ROLES.filter((role) => nextRoles[role] && !before?.[role]);
  const lost = ADMIN_ROLES.filter((role) => !nextRoles[role] && before?.[role]);
  const parts = [
    emailChanged ? `changed email from ${before?.email ?? "none"} to ${nextEmail}` : "",
    gained.length ? `granted ${roleList(gained)}` : "",
    lost.length ? `removed ${roleList(lost)}` : "",
  ].filter(Boolean);

  await recordAudit({
    action: "update",
    section: "users",
    entity: "admin user",
    entityId: id,
    entityLabel: data.email,
    summary: parts.length
      ? `Updated ${data.email}: ${parts.join(" and ")}`
      : `Saved ${data.email} with no change`,
    before,
    after: data,
    metadata: {
      granted: gained.length ? roleList(gained) : "Nothing",
      removed: lost.length ? roleList(lost) : "Nothing",
    },
  });

  return NextResponse.json(data);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const currentUser = await adminCaller();
  if (currentUser?.id === id) {
    return NextResponse.json({ error: "You can't remove your own access." }, { status: 400 });
  }

  const supabase = createServiceClient();
  if (await wouldRemoveLastSuperAdmin(supabase, id, false)) {
    return NextResponse.json(
      { error: "Can't remove the last remaining Super Admin." },
      { status: 400 },
    );
  }

  const before = await readForAudit("admin_roles", id, "*", "auth_user_id");

  await deleteLogin(supabase, id);
  const { error } = await supabase.from("admin_roles").delete().eq("auth_user_id", id);
  if (error) {
    const status = error.message.includes("last remaining Super Admin") ? 400 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }

  // Note the audit row outlives the auth.users row it points at — see the
  // comment on the missing foreign key in the migration.
  await recordAudit({
    action: "delete",
    section: "users",
    entity: "admin user",
    entityId: id,
    entityLabel: (before?.email as string) ?? id,
    summary: `Removed the admin login for ${before?.email ?? id}`,
    before,
  });

  return NextResponse.json({ ok: true });
}
