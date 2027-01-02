import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { changeSignInEmail, updateEmailCopies } from "../../lib/signInEmail";

/**
 * Changing a sign-in email carries every copy of it along (lib/signInEmail.ts),
 * whichever of the admin, Destiny One or the staff portal it was changed from.
 */

const ID = "11111111-1111-1111-1111-111111111111";
const OLD = "old@example.org";
const NEW = "new@example.org";

interface World {
  staffEmail?: string | null;
  authErrors?: (string | null)[];
  adminRolesError?: string;
  throwOn?: string;
}

/** Just enough of the service client to record what would be written, and to whom. */
function fakeService({ staffEmail, authErrors = [], adminRolesError, throwOn }: World = {}) {
  const calls: string[] = [];
  const service = {
    auth: {
      admin: {
        updateUserById: async (id: string, { email }: { email: string }) => {
          calls.push(`auth ${id === ID} ${email}`);
          const message = authErrors.shift();
          return { error: message ? { message } : null };
        },
      },
    },
    from(table: string) {
      if (table === throwOn) throw new Error("no connection");
      return {
        update: (values: Record<string, string>) => ({
          eq: async (column: string, value: string) => {
            calls.push(`${table} ${values.email ?? values.assignee_email} where ${column}=${value}`);
            return { error: table === "admin_roles" && adminRolesError ? { message: adminRolesError } : null };
          },
        }),
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: staffEmail === undefined ? null : { id: "staff-1", email: staffEmail },
              error: null,
            }),
          }),
        }),
      };
    },
  };
  return { service: service as unknown as Parameters<typeof changeSignInEmail>[0], calls };
}

const AUTH = `auth true ${NEW}`;
const ADMIN = `admin_roles ${NEW} where auth_user_id=${ID}`;
const STAFF = `hr_staff ${NEW} where id=staff-1`;
const TICKETS = `design_tickets ${NEW} where assignee_auth_user_id=${ID}`;

test("the sign-in email and every copy change together", async () => {
  const { service, calls } = fakeService({ staffEmail: " Old@Example.org " });
  expect(await changeSignInEmail(service, ID, OLD, NEW)).toBe("ok");
  expect(calls).toEqual([AUTH, ADMIN, STAFF, TICKETS]);
});

test("a different contact address on the staff record is left alone", async () => {
  const { service, calls } = fakeService({ staffEmail: "personal@example.org" });
  await changeSignInEmail(service, ID, OLD, NEW);
  expect(calls).toEqual([AUTH, ADMIN, TICKETS]);
});

test("unless it's the field they were editing, as in the staff portal", async () => {
  const { service, calls } = fakeService({ staffEmail: "personal@example.org" });
  await changeSignInEmail(service, ID, OLD, NEW, { staffContact: true });
  expect(calls).toEqual([AUTH, ADMIN, STAFF, TICKETS]);
});

test("no old address never matches a staff record with no address", async () => {
  const { service, calls } = fakeService({ staffEmail: null });
  await changeSignInEmail(service, ID, null, NEW);
  expect(calls).not.toContain(STAFF);
});

test("an address someone else has changes nothing", async () => {
  const { service, calls } = fakeService({
    staffEmail: OLD,
    authErrors: ["A user with this email address has already been registered"],
  });
  expect(await changeSignInEmail(service, ID, OLD, NEW)).toBe("taken");
  expect(calls).toEqual([AUTH]);
});

test("any other refusal changes nothing", async () => {
  const { service, calls } = fakeService({ staffEmail: OLD, authErrors: ["boom"] });
  expect(await changeSignInEmail(service, ID, OLD, NEW)).toBe("failed");
  expect(calls).toEqual([AUTH]);
});

test("if admin_roles can't be saved, the sign-in email goes back", async () => {
  const { service, calls } = fakeService({ staffEmail: OLD, adminRolesError: "boom" });
  expect(await changeSignInEmail(service, ID, OLD, NEW)).toBe("failed");
  expect(calls).toEqual([AUTH, ADMIN, `auth true ${OLD}`]);
});

test("if it can't go back either, the change stands and the copies follow it", async () => {
  const { service, calls } = fakeService({ staffEmail: OLD, adminRolesError: "boom", authErrors: [null, "boom"] });
  expect(await changeSignInEmail(service, ID, OLD, NEW)).toBe("ok");
  expect(calls).toEqual([AUTH, ADMIN, `auth true ${OLD}`, STAFF, TICKETS]);
});

test("a copy that can't be reached never throws", async () => {
  const { service } = fakeService({ staffEmail: OLD, throwOn: "hr_staff" });
  await expect(updateEmailCopies(service, ID, OLD, NEW)).resolves.toBeUndefined();
});

/* ── Wiring ────────────────────────────────────────────────────────────────── */

function sources(dir: string): string[] {
  return readdirSync(join(process.cwd(), dir), { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path))
    .map((path) => `${dir}/${path.replaceAll("\\", "/")}`);
}

test("nothing sets a sign-in email without carrying the copies", () => {
  const files = [...sources("app"), ...sources("lib")];
  const matching = (pattern: RegExp) =>
    files.filter((path) => pattern.test(readFileSync(join(process.cwd(), path), "utf8"))).sort();

  // Only the one helper calls Supabase with a new email…
  expect(matching(/^(?!\s*(\/\/|\*)).*\.updateUser\(\{[^}]*\bemail\b/m)).toEqual([]);
  expect(matching(/\.updateUserById\([^;]*?\bemail\b[^;]*?\);/)).toEqual(["lib/staffLogins.ts"]);

  // …and everyone who uses that helper also updates the copies.
  const users = matching(/\bupdateLoginEmail\(/).filter((path) => path !== "lib/staffLogins.ts");
  expect(users).toEqual(["app/api/admin/users/[id]/route.ts", "lib/adminEmailChange.server.ts", "lib/signInEmail.ts"]);
  for (const path of users) {
    expect(readFileSync(join(process.cwd(), path), "utf8"), path).toContain("updateEmailCopies(");
  }
  expect(matching(/\bchangeSignInEmail\(/)).toEqual([
    "lib/destinyOne/emailChange.server.ts",
    "lib/portalEmailChange.server.ts",
    "lib/signInEmail.ts",
  ]);
});
