import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  confirmAdminEmailChange,
  startAdminEmailChange,
  ticketSubject,
  type ConfirmDeps,
  type StartDeps,
} from "../../lib/adminEmailChange";
import { issueTicket } from "../../lib/destinyOne/emailChange";
import { NO_ROLES, hasAccess } from "../../lib/adminRoles";

/**
 * An admin changing their own sign-in email (lib/adminEmailChange.ts). The
 * rules: it's really them, the new address is proven before anything changes,
 * guessing is capped, and the copies of the address stay in step.
 */

const SECRET = "test-secret-that-is-long-enough-1234";
const USER = { id: "11111111-1111-1111-1111-111111111111", email: "old@example.org" };
const NEW = "new@example.org";

function startWith(over: Partial<StartDeps> = {}) {
  const sent: { to: string; code: string }[] = [];
  const deps: StartDeps = {
    secret: SECRET,
    allowed: async () => true,
    verifyAuthenticator: async (code) => code === "111222",
    sendCode: async (to, code) => {
      sent.push({ to, code });
      return true;
    },
    ...over,
  };
  return { deps, sent };
}

function confirmWith(over: Partial<ConfirmDeps> = {}) {
  const calls: string[] = [];
  const log = (line: string) => void calls.push(line);
  const deps: ConfirmDeps = {
    secret: SECRET,
    allowed: async () => true,
    locked: async () => false,
    recordWrongCode: async () => (log("wrong"), false),
    setSignInEmail: async (email) => (log(`auth ${email}`), "ok"),
    setAdminRowEmail: async (email) => (log(`admin_roles ${email}`), true),
    updateCopies: async (from, to) => log(`copies ${from} > ${to}`),
    notifyOldAddress: async (from, to) => log(`notice to ${from} about ${to}`),
    audit: async (from, to) => log(`audit ${from} > ${to}`),
    ...over,
  };
  return { deps, calls };
}

const ticketFor = (user = USER, code = "123456", ttl?: number) =>
  issueTicket(ticketSubject(user), NEW, code, SECRET, ttl);

/* ── Step 1 ────────────────────────────────────────────────────────────────── */

test("the code goes to the new address, and that code finishes the change", async () => {
  const { deps, sent } = startWith();
  const started = await startAdminEmailChange(USER, { email: NEW, authenticatorCode: "111222" }, deps);
  if (!started.ok) throw new Error(started.error);
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe(NEW);
  expect(started.ticket).not.toContain(sent[0].code);

  const { deps: confirm } = confirmWith();
  expect(await confirmAdminEmailChange(USER, { ticket: started.ticket, code: sent[0].code }, confirm)).toEqual({
    ok: true,
    email: NEW,
  });
});

test("a wrong authenticator code sends nothing", async () => {
  const { deps, sent } = startWith();
  const result = await startAdminEmailChange(USER, { email: NEW, authenticatorCode: "999999" }, deps);
  expect(result).toMatchObject({ ok: false, status: 400 });
  expect(sent).toEqual([]);
});

test("over the limit, the authenticator code isn't even checked", async () => {
  let checked = false;
  const { deps, sent } = startWith({
    allowed: async () => false,
    verifyAuthenticator: async () => (checked = true),
  });
  const result = await startAdminEmailChange(USER, { email: NEW, authenticatorCode: "111222" }, deps);
  expect(result).toMatchObject({ ok: false, status: 429 });
  expect(checked).toBe(false);
  expect(sent).toEqual([]);
});

test("your current email is refused, and a refused send is reported", async () => {
  const input = { email: "old@example.org", authenticatorCode: "111222" };
  expect(await startAdminEmailChange({ ...USER, email: "Old@Example.org" }, input, startWith().deps)).toMatchObject({
    ok: false,
    status: 400,
  });
  const { deps } = startWith({ sendCode: async () => false });
  expect(await startAdminEmailChange(USER, { ...input, email: NEW }, deps)).toMatchObject({ ok: false, status: 502 });
});

/* ── Step 2 ────────────────────────────────────────────────────────────────── */

test("the right code changes the login, then every copy, then records and tells the old address", async () => {
  const { deps, calls } = confirmWith();
  const result = await confirmAdminEmailChange(USER, { ticket: ticketFor(), code: "123456" }, deps);
  expect(result).toEqual({ ok: true, email: NEW });
  expect(calls).toEqual([
    `auth ${NEW}`,
    `admin_roles ${NEW}`,
    `copies ${USER.email} > ${NEW}`,
    `audit ${USER.email} > ${NEW}`,
    `notice to ${USER.email} about ${NEW}`,
  ]);
});

test("a wrong code changes nothing and is counted", async () => {
  const { deps, calls } = confirmWith();
  const result = await confirmAdminEmailChange(USER, { ticket: ticketFor(), code: "654321" }, deps);
  expect(result).toMatchObject({ ok: false, status: 400 });
  expect(calls).toEqual(["wrong"]);
});

test("guessing is capped: the limit and the lockout both refuse even the right code", async () => {
  for (const over of [{ allowed: async () => false }, { locked: async () => true }]) {
    const { deps, calls } = confirmWith(over);
    const result = await confirmAdminEmailChange(USER, { ticket: ticketFor(), code: "123456" }, deps);
    expect(result).toMatchObject({ ok: false, status: 429 });
    expect(calls).toEqual([]);
  }
  const { deps } = confirmWith({ recordWrongCode: async () => true });
  expect(await confirmAdminEmailChange(USER, { ticket: ticketFor(), code: "654321" }, deps)).toMatchObject({
    ok: false,
    status: 429,
  });
});

test("only your own, live, admin-issued ticket works", async () => {
  const bad = {
    "another account's": ticketFor({ ...USER, id: "22222222-2222-2222-2222-222222222222" }),
    expired: ticketFor(USER, "123456", -1),
    // The Destiny One app's own email change asks for no authenticator code.
    "a Destiny One": issueTicket(USER.id, NEW, "123456", SECRET),
    "issued before the email last changed": ticketFor({ ...USER, email: "older@example.org" }),
    forged: issueTicket(ticketSubject(USER), NEW, "123456", "a-different-secret-entirely-00000"),
  };
  for (const [name, ticket] of Object.entries(bad)) {
    const { deps, calls } = confirmWith();
    const result = await confirmAdminEmailChange(USER, { ticket, code: "123456" }, deps);
    expect(result, name).toMatchObject({ ok: false, status: 400 });
    expect(calls, name).toEqual([]);
  }
});

test("'already in use' is only said after the right code", async () => {
  const taken = { setSignInEmail: async () => "taken" as const };
  const wrong = await confirmAdminEmailChange(USER, { ticket: ticketFor(), code: "654321" }, confirmWith(taken).deps);
  expect(wrong).toMatchObject({ ok: false, status: 400 });

  const { deps, calls } = confirmWith(taken);
  expect(await confirmAdminEmailChange(USER, { ticket: ticketFor(), code: "123456" }, deps)).toMatchObject({
    ok: false,
    status: 409,
  });
  expect(calls).toEqual([]);
});

test("if admin_roles can't be updated the login goes back, and nothing is announced", async () => {
  const { deps, calls } = confirmWith({ setAdminRowEmail: async () => false });
  const result = await confirmAdminEmailChange(USER, { ticket: ticketFor(), code: "123456" }, deps);
  expect(result).toMatchObject({ ok: false, status: 502 });
  expect(calls).toEqual([`auth ${NEW}`, `auth ${USER.email}`]);
});

/* ── Wiring ────────────────────────────────────────────────────────────────── */

test("every admin can reach it, and nothing beside it opened up", () => {
  expect(hasAccess(NO_ROLES, "/api/admin/me/email")).toBe(true);
  expect(hasAccess(NO_ROLES, "/api/admin/me/email/confirm")).toBe(true);
  expect(hasAccess(NO_ROLES, "/api/admin/me/email/other")).toBe(false);
  expect(hasAccess(NO_ROLES, "/api/admin/me/emails")).toBe(false);
});

test("both routes take the account from a two-factor session", () => {
  for (const path of ["route.ts", "confirm/route.ts"]) {
    const source = readFileSync(join(process.cwd(), "app/api/admin/me/email", path), "utf8");
    expect(source, path).toContain("await signedInAdmin()");
    expect(source, path).toContain('admin.level !== "aal2"');
    expect(source, path).toContain("id: admin.user.id");
  }
});
