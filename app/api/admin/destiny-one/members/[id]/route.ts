import { NextResponse } from "next/server";
import { adultOnFromDateOfBirth, todayInLondon } from "@destiny/shared";
import { createServiceClient } from "@/utils/supabase/service";
import { recordAudit } from "@/lib/audit.server";
import { communityMemberships, getMember } from "@/lib/destinyOne/adminData.server";
import { callerRoles, dbFailure, parseBody, requireDestinyOneAdmin } from "@/lib/destinyOne/admin.server";
import { ChurchSuiteUnavailable, getChild, getContact } from "@/lib/destinyOne/churchsuite.server";
import { detachSignIn, eraseMember, hasWebsiteAccess } from "@/lib/destinyOne/identity.server";
import { adultOnForDecision } from "@/lib/destinyOne/onboarding";
import { adminMemberSchema } from "@/lib/destinyOne/schemas";

// GET    /api/admin/destiny-one/members/[id] — one member, with their communities and groups
// PATCH  /api/admin/destiny-one/members/[id]
//          { displayName?, roles?, status?: active|suspended, age?: { adult, dateOfBirth? },
//            churchsuite?: { kind, id } | null }
//        Staff are the source of truth for names and ages now (not ChurchSuite).
//        Suspending takes them out of every group's counts at once; any group
//        left with < 2 adults pauses. Leader roles need an adult (the database
//        enforces it). Changing the ChurchSuite link is Super Admin only: "Sign
//        in with ChurchSuite" opens whichever account a record is linked to, so
//        the link decides who can get in.
// DELETE /api/admin/destiny-one/members/[id] — GDPR erasure, as if they'd
//        deleted their own account. A website admin's or staff member's
//        sign-in is kept.

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const id = (await params).id;

  const member = await getMember(id);
  if (!member) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ member, ...(await communityMemberships(id)) });
}

export async function PATCH(request: Request, { params }: Params) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const id = (await params).id;

  const body = await parseBody(request, adminMemberSchema);
  if ("response" in body) return body.response;
  const input = body.data;

  const before = await getMember(id);
  if (!before) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const update: Record<string, unknown> = {};
  if (input.displayName) update.display_name = input.displayName;
  if (input.roles) update.roles = input.roles;
  if (input.status) {
    if (input.status === "active" && !before.verifiedAt && !input.age) {
      return NextResponse.json(
        { error: "Confirm whether they're an adult or under 18 before activating them." },
        { status: 422 },
      );
    }
    update.status = input.status;
  }
  if (input.age) {
    const decided = adultOnForDecision(input.age, todayInLondon(), adultOnFromDateOfBirth);
    if (!decided.ok) return NextResponse.json({ error: decided.error }, { status: 422 });
    Object.assign(update, {
      adult_on: decided.adultOn,
      verified_at: new Date().toISOString(),
      verified_by: admin.userId,
      verification_source: "admin",
    });
  }
  let linkBefore: Record<string, unknown> | null = null;
  if (input.churchsuite !== undefined) {
    const access = await callerRoles();
    if (access instanceof NextResponse) return access;
    if (!access.roles.super_admin) {
      return NextResponse.json(
        { error: "Only a Super Admin can change a ChurchSuite link, because it decides who can sign in to this account." },
        { status: 403 },
      );
    }
    const { data: current, error: linkError } = await createServiceClient()
      .from("d1_members")
      .select("churchsuite_contact_id, churchsuite_child_id")
      .eq("id", id)
      .single();
    if (linkError) return dbFailure(linkError);
    linkBefore = current;
    if (input.churchsuite === null) {
      Object.assign(update, { churchsuite_contact_id: null, churchsuite_child_id: null });
    } else {
      try {
        const person =
          input.churchsuite.kind === "contact"
            ? await getContact(input.churchsuite.id)
            : await getChild(input.churchsuite.id);
        if (!person) return NextResponse.json({ error: "No such ChurchSuite record." }, { status: 404 });
      } catch (err) {
        if (err instanceof ChurchSuiteUnavailable) {
          return NextResponse.json({ error: "ChurchSuite isn't available." }, { status: 503 });
        }
        throw err;
      }
      Object.assign(update, {
        churchsuite_contact_id: input.churchsuite.kind === "contact" ? input.churchsuite.id : null,
        churchsuite_child_id: input.churchsuite.kind === "child" ? input.churchsuite.id : null,
      });
    }
  }

  const { error } = await createServiceClient().from("d1_members").update(update).eq("id", id);
  if (error) return dbFailure(error);

  const after = await getMember(id);
  await recordAudit({
    action: "update",
    section: "destiny_one",
    entity: "app member",
    entityId: id,
    entityLabel: after?.displayName ?? before.displayName,
    summary: input.status === "suspended"
      ? `Suspended the Destiny One account "${before.displayName}"`
      : input.status === "active" && before.status !== "active"
        ? `Reinstated the Destiny One account "${before.displayName}"`
        : linkBefore
          ? `Changed the ChurchSuite link on the Destiny One account "${before.displayName}"`
          : `Changed the Destiny One account "${before.displayName}"`,
    before: { ...linkBefore, displayName: before.displayName, status: before.status, roles: before.roles, isAdult: before.isAdult },
    after: after
      ? {
          ...(linkBefore && {
            churchsuite_contact_id: update.churchsuite_contact_id,
            churchsuite_child_id: update.churchsuite_child_id,
          }),
          displayName: after.displayName,
          status: after.status,
          roles: after.roles,
          isAdult: after.isAdult,
        }
      : null,
  });
  return NextResponse.json({ member: after });
}

export async function DELETE(_request: Request, { params }: Params) {
  const admin = await requireDestinyOneAdmin();
  if (admin instanceof NextResponse) return admin;
  const id = (await params).id;

  const supabase = createServiceClient();
  const { data: row } = await supabase
    .from("d1_members")
    .select("id, display_name, auth_user_id")
    .eq("id", id)
    .maybeSingle();
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Looked up before anything is erased: if it can't be read, nothing is deleted.
  const keepSignIn = row.auth_user_id ? await hasWebsiteAccess(row.auth_user_id) : false;
  if (keepSignIn === null) {
    return NextResponse.json({ error: "Something went wrong. Nothing was deleted." }, { status: 503 });
  }

  const error = await eraseMember(id);
  if (error) return dbFailure(error);

  let signInFailed = false;
  if (keepSignIn) {
    await detachSignIn(id);
  } else if (row.auth_user_id) {
    const { error: authError } = await supabase.auth.admin.deleteUser(row.auth_user_id);
    if (authError) {
      console.error("⚠️ Destiny One erase: auth user delete failed:", authError.message);
      signInFailed = true;
    }
  }

  await recordAudit({
    action: "delete",
    section: "destiny_one",
    entity: "app member",
    entityId: id,
    entityLabel: row.display_name,
    summary: `Deleted the Destiny One account "${row.display_name}"${
      keepSignIn ? " (their website sign-in was kept)" : signInFailed ? " (removing their sign-in failed)" : ""
    }`,
  });
  if (signInFailed) {
    return NextResponse.json(
      { error: "Their data was removed, but their sign-in couldn't be deleted. Please try again." },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true });
}
