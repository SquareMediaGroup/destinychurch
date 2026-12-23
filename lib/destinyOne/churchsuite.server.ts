// Destiny One — ChurchSuite API v2 client (the network half; the pure mapping
// lives in churchsuite.ts).
//
// ONE credential is all it needs. In ChurchSuite: Account > OAuth Apps > add
// an app, with the redirect URL
//     <site>/api/app/v1/one/auth/churchsuite/callback
// then "Add secret" on the app's page. Its Client Identifier and Client
// Secret go in Vercel as:
//
//   CHURCHSUITE_CLIENT_ID / CHURCHSUITE_CLIENT_SECRET
//     Used two ways:
//       - client credentials: the server's own API access (look people up,
//         create a newcomer's contact, add them to a flow, event sign-ups,
//         small group members). Scopes: CHURCHSUITE_SCOPES, default below.
//       - "Sign in with ChurchSuite": OpenID Connect, authorisation code +
//         PKCE, scope `openid profile email` (CHURCHSUITE_SIGNIN_SCOPES). Since
//         Aug 2026 this works for every My ChurchSuite member, children
//         included, not just staff users.
//
// Everything else is optional and has a default (see docs/churchsuite-setup.md):
//   CHURCHSUITE_OAUTH_CLIENT_ID / _SECRET  a separate app just for sign-in
//   CHURCHSUITE_SCOPES                     API scopes for client credentials
//   CHURCHSUITE_SIGNIN_SCOPES              OIDC scopes for sign-in
//   CHURCHSUITE_ACCOUNT                    "destinytees" (destinytees.churchsuite.com)
//   CHURCHSUITE_WELCOME_FLOW_ID / _STAGE_ID  newcomer flow (sends the My ChurchSuite invite)
//   CHURCHSUITE_NEW_CONTACT_SITE_IDS       comma list; default all sites
//   CHURCHSUITE_AUTO_APPROVE               all | adults | none (default all)
//   D1_EMAIL_SIGN_IN                       admins | everyone
//   D1_JOIN_URL                            fallback "I'm new" link
//
// The app never talks to ChurchSuite directly.
//
// Token requests use HTTP Basic client authentication: ChurchSuite's token
// endpoint advertises only client_secret_basic and none
// (login.churchsuite.com/.well-known/openid-configuration).
//
// Outage behaviour (§5.3): every read throws ChurchSuiteUnavailable rather
// than returning "not found" when ChurchSuite can't be reached, so callers can
// treat an outage as "no change" instead of "this person is gone".

import "server-only";
import { toPerson, type CsPerson } from "@/lib/destinyOne/churchsuite";

const API = "https://api.churchsuite.com/v2";
export const CHURCHSUITE_AUTHORIZE_URL = "https://login.churchsuite.com/oauth2/authorize";
const TOKEN_URL = "https://login.churchsuite.com/oauth2/token";
const USERINFO_URL = "https://login.churchsuite.com/oauth2/userinfo";
const TIMEOUT_MS = 8000;

/** What the server asks for by default. Read-only modules stay read-only. */
export const DEFAULT_API_SCOPES = [
  "addressbook.read",
  "addressbook.write",
  "children.read",
  "calendar.read",
  "calendar.write",
  "smallgroups.read",
  "smallgroups.write",
].join(" ");
export const DEFAULT_SIGNIN_SCOPES = "openid profile email";

export class ChurchSuiteUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChurchSuiteUnavailable";
  }
}

/** ChurchSuite answered, and said no (bad input, missing scope, duplicate). */
export class ChurchSuiteRejected extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ChurchSuiteRejected";
  }
}

// ── Configuration ───────────────────────────────────────────────────────────

const env = (name: string): string | null => process.env[name]?.trim() || null;

function positiveInt(name: string): number | null {
  const v = Number(env(name));
  return Number.isSafeInteger(v) && v > 0 ? v : null;
}

export function churchSuiteAccount(): string {
  return (env("CHURCHSUITE_ACCOUNT") ?? "destinytees").replace(/\.churchsuite\.com.*$/i, "").replace(/^https?:\/\//, "");
}

/** https://destinytees.churchsuite.com — My ChurchSuite and the public forms. */
export function churchSuiteOrigin(): string {
  return `https://${churchSuiteAccount()}.churchsuite.com`;
}

export function churchSuiteConfigured(): boolean {
  return Boolean(env("CHURCHSUITE_CLIENT_ID") && env("CHURCHSUITE_CLIENT_SECRET"));
}

export function oauthClient(): { id: string; secret: string } | null {
  const id = env("CHURCHSUITE_OAUTH_CLIENT_ID") ?? env("CHURCHSUITE_CLIENT_ID");
  const secret = env("CHURCHSUITE_OAUTH_CLIENT_SECRET") ?? env("CHURCHSUITE_CLIENT_SECRET");
  return id && secret ? { id, secret } : null;
}

/** "Sign in with ChurchSuite" is on: the app shows it as the main way in. */
export function churchSuiteSignInEnabled(): boolean {
  return oauthClient() !== null && Boolean(env("DESTINY_ONE_SECRET"));
}

export function signInScopes(): string {
  return env("CHURCHSUITE_SIGNIN_SCOPES") ?? DEFAULT_SIGNIN_SCOPES;
}

/**
 * Who may sign in with an emailed code or a password. Kai, 2026-12-04: only
 * people who can sign in to Destiny Admin; everyone else uses ChurchSuite. So
 * the default is "admins" once ChurchSuite sign-in is on, and "everyone"
 * before then (otherwise nobody but admins could get in at all).
 */
export function emailSignInPolicy(): "admins" | "everyone" {
  const set = env("D1_EMAIL_SIGN_IN")?.toLowerCase();
  if (set === "admins" || set === "everyone") return set;
  return churchSuiteSignInEnabled() ? "admins" : "everyone";
}

/**
 * Whether a ChurchSuite sign-in makes the member active straight away, or
 * leaves them pending for a Destiny One Admin like any other request.
 */
export function autoApprovePolicy(): "all" | "adults" | "none" {
  const set = env("CHURCHSUITE_AUTO_APPROVE")?.toLowerCase();
  return set === "adults" || set === "none" ? set : "all";
}

export function welcomeFlow(): { flowId: number; stageId: number } | null {
  const flowId = positiveInt("CHURCHSUITE_WELCOME_FLOW_ID");
  const stageId = positiveInt("CHURCHSUITE_WELCOME_FLOW_STAGE_ID");
  return flowId && stageId ? { flowId, stageId } : null;
}

function newContactSites(): { all_sites: boolean; site_ids: number[] } {
  const ids = (env("CHURCHSUITE_NEW_CONTACT_SITE_IDS") ?? "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isSafeInteger(n) && n > 0);
  return ids.length ? { all_sites: false, site_ids: ids } : { all_sites: true, site_ids: [] };
}

/** Where "New to Destiny Church?" sends people when the welcome flow isn't set up: the "I'm New" form. */
export function joinUrl(): string {
  return env("D1_JOIN_URL") ?? `${churchSuiteOrigin()}/embed/addressbook/form`;
}

// ── HTTP ────────────────────────────────────────────────────────────────────

function basicAuth(id: string, secret: string): string {
  // RFC 6749 §2.3.1: form-urlencode each part before joining.
  const enc = (s: string) => encodeURIComponent(s).replace(/%20/g, "+");
  return `Basic ${Buffer.from(`${enc(id)}:${enc(secret)}`).toString("base64")}`;
}

async function tokenRequest(
  client: { id: string; secret: string },
  form: Record<string, string>,
): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        Authorization: basicAuth(client.id, client.secret),
      },
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    throw new ChurchSuiteUnavailable(`ChurchSuite token request failed: ${String(err)}`);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    // 4xx on the token endpoint is a bad code/credential/scope, not an outage.
    const detail = [json.error, json.error_description].filter(Boolean).join(": ");
    if (res.status >= 400 && res.status < 500) {
      throw new ChurchSuiteRejected(`ChurchSuite rejected the token request (${res.status}) ${detail}`.trim(), res.status);
    }
    throw new ChurchSuiteUnavailable(`ChurchSuite token endpoint returned ${res.status}`);
  }
  return json;
}

// ── App credential (client credentials) ─────────────────────────────────────

let cached: { token: string; expiresAt: number; scope: string | null } | null = null;

async function appToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.token;

  const id = env("CHURCHSUITE_CLIENT_ID");
  const secret = env("CHURCHSUITE_CLIENT_SECRET");
  if (!id || !secret) throw new ChurchSuiteUnavailable("ChurchSuite API credentials are not configured.");

  const json = await tokenRequest(
    { id, secret },
    { grant_type: "client_credentials", scope: env("CHURCHSUITE_SCOPES") ?? DEFAULT_API_SCOPES },
  );
  const token = typeof json.access_token === "string" ? json.access_token : null;
  if (!token) throw new ChurchSuiteUnavailable("ChurchSuite returned no access token.");
  const ttl = typeof json.expires_in === "number" ? json.expires_in : 3600;
  cached = { token, expiresAt: Date.now() + ttl * 1000, scope: typeof json.scope === "string" ? json.scope : null };
  return token;
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function request(
  method: Method,
  path: string,
  opts: { params?: Record<string, string | string[]>; body?: unknown; bearer?: string } = {},
): Promise<unknown> {
  const token = opts.bearer ?? (await appToken());
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(opts.params ?? {})) {
    for (const item of Array.isArray(v) ? v : [v]) qs.append(k, item);
  }
  const url = `${API}${path}${qs.size ? `?${qs}` : ""}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    throw new ChurchSuiteUnavailable(`ChurchSuite request failed: ${String(err)}`);
  }
  if (res.status === 401 && !opts.bearer) cached = null;
  if (method === "GET" && res.status === 404) return null;
  if (res.status === 204) return null;
  if (res.status >= 500 || res.status === 429) {
    throw new ChurchSuiteUnavailable(`ChurchSuite ${method} ${path} returned ${res.status}`);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (json as { error?: { message?: string } | string } | null)?.error;
    const text = typeof message === "string" ? message : message?.message;
    if (method === "GET") throw new ChurchSuiteUnavailable(`ChurchSuite ${path} returned ${res.status}`);
    throw new ChurchSuiteRejected(`ChurchSuite ${method} ${path} returned ${res.status}${text ? `: ${text}` : ""}`, res.status);
  }
  return json;
}

const get = (path: string, params: Record<string, string | string[]> = {}) => request("GET", path, { params });

function dataArray(json: unknown): unknown[] {
  const data = (json as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? data : [];
}

function dataObject(json: unknown): unknown {
  return (json as { data?: unknown } | null)?.data ?? null;
}

function idOf(json: unknown): number | null {
  const id = Number((dataObject(json) as { id?: unknown } | null)?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ── Lookups ─────────────────────────────────────────────────────────────────

/**
 * Everyone in Address Book and Children whose record fuzzy-matches the email.
 * The caller does the exact match (pickByEmail) — `q` also matches names etc.
 */
export async function findPeopleByEmail(email: string): Promise<CsPerson[]> {
  const params = { q: email, status: "active", per_page: "25" };
  const [contacts, children] = await Promise.all([
    get("/addressbook/contacts", params),
    get("/children/children", params),
  ]);
  return [
    ...dataArray(contacts).map((r) => toPerson(r, "contact")),
    ...dataArray(children).map((r) => toPerson(r, "child")),
  ].filter((p): p is CsPerson => p !== null);
}

export async function getContact(id: number): Promise<CsPerson | null> {
  return toPerson(dataObject(await get(`/addressbook/contacts/${id}`)), "contact");
}

export async function getChild(id: number): Promise<CsPerson | null> {
  return toPerson(dataObject(await get(`/children/children/${id}`)), "child");
}

// ── Writes ──────────────────────────────────────────────────────────────────
//
// What API v2 lets us change (researched 2026-12-05, again 2026-12-23).
// Attendance, giving and children's groups are read-only. On rotas we can add
// and remove dates someone is away (`rotas.write`), but not who is serving.
// There are no check-in endpoints, and nothing that takes a payment: a paid
// ticket is always bought on ChurchSuite's own page; and the API cannot send a My ChurchSuite invite (login.invited is
// read-only), which is why newcomers go through a flow whose stage sends it.

export type CsPersonRef = { type: "addressbook_contact" | "children_child"; id: number };

export const personRef = (p: { kind: "contact" | "child"; id: number }): CsPersonRef => ({
  type: p.kind === "child" ? "children_child" : "addressbook_contact",
  id: p.id,
});

/** A new Address Book contact. Only what the person typed: no phone, no address. */
export async function createContact(input: {
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth?: string | null;
}): Promise<number> {
  const json = await request("POST", "/addressbook/contacts", {
    body: {
      first_name: input.firstName.slice(0, 50),
      last_name: input.lastName.slice(0, 50),
      email: input.email.slice(0, 100),
      ...(input.dateOfBirth ? { date_of_birth: input.dateOfBirth } : {}),
      ...newContactSites(),
    },
  });
  const id = idOf(json);
  if (!id) throw new ChurchSuiteUnavailable("ChurchSuite created the contact but returned no id.");
  return id;
}

/** Puts a contact into an Address Book flow at a stage. Stage actions (like "Send My ChurchSuite invite") run in ChurchSuite. */
export async function addContactToFlow(contactId: number, flow: { flowId: number; stageId: number }): Promise<void> {
  const existing = await get("/addressbook/flow_trackings", {
    "flow_ids[]": String(flow.flowId),
    "contact_ids[]": String(contactId),
  });
  if (dataArray(existing).length) return; // already in it: don't send a second invite
  await request("POST", "/addressbook/flow_trackings", {
    body: { flow_id: flow.flowId, stage_id: flow.stageId, person: { type: "addressbook_contact", id: contactId } },
  });
}

/** A calendar sign-up (a real RSVP in ChurchSuite). Returns the sign-up id. */
export async function createEventSignup(eventId: number, person: CsPersonRef, ticketId?: number): Promise<number | null> {
  const json = await request("POST", "/calendar/signups", {
    body: { event_id: eventId, person, ...(ticketId ? { ticket_id: ticketId } : {}) },
  });
  return idOf(json);
}

export async function deleteEventSignup(signupId: number): Promise<void> {
  await request("DELETE", `/calendar/signups/${signupId}`);
}

/** Adds someone to a small group, pending by default so the group leader confirms in ChurchSuite. */
export async function addSmallGroupMember(
  groupId: number,
  person: CsPersonRef,
  status: "active" | "pending" = "pending",
): Promise<number | null> {
  const json = await request("POST", "/smallgroups/members", { body: { group_id: groupId, person, status } });
  return idOf(json);
}

// ── Rotas and Planning (read-only; the Church tab's serving section) ───────
//
// Each is read with a token of its own: `rotas.read` (CHURCHSUITE_ROTA_SCOPES)
// and `planning.read` (CHURCHSUITE_PLANNING_SCOPES). Kept apart from the main token on purpose: if the account or
// the OAuth App doesn't have the Rotas module, only this token is refused and
// sign-in and the rest of the API carry on. Checklists then show the team list.

type CsModule = "rotas" | "rotasWrite" | "planning";

const MODULE_SCOPES: Record<CsModule, { env: string; fallback: string }> = {
  rotas: { env: "CHURCHSUITE_ROTA_SCOPES", fallback: "rotas.read" },
  // On its own, so an OAuth App without it only loses "Save dates away".
  rotasWrite: { env: "CHURCHSUITE_ROTA_WRITE_SCOPES", fallback: "rotas.write" },
  planning: { env: "CHURCHSUITE_PLANNING_SCOPES", fallback: "planning.read" },
};

const moduleCached = new Map<CsModule, { token: string; expiresAt: number }>();

async function moduleToken(mod: CsModule): Promise<string> {
  const held = moduleCached.get(mod);
  if (held && held.expiresAt > Date.now() + 30_000) return held.token;
  const id = env("CHURCHSUITE_CLIENT_ID");
  const secret = env("CHURCHSUITE_CLIENT_SECRET");
  if (!id || !secret) throw new ChurchSuiteUnavailable("ChurchSuite API credentials are not configured.");
  const scopes = MODULE_SCOPES[mod];
  let json: Record<string, unknown>;
  try {
    json = await tokenRequest({ id, secret }, { grant_type: "client_credentials", scope: env(scopes.env) ?? scopes.fallback });
  } catch (err) {
    // A refused scope is "no rotas (or plans) for us", which callers treat like an outage.
    throw new ChurchSuiteUnavailable(err instanceof Error ? err.message : String(err));
  }
  const token = typeof json.access_token === "string" ? json.access_token : null;
  if (!token) throw new ChurchSuiteUnavailable(`ChurchSuite returned no access token for ${mod}.`);
  const ttl = typeof json.expires_in === "number" ? json.expires_in : 3600;
  moduleCached.set(mod, { token, expiresAt: Date.now() + ttl * 1000 });
  return token;
}

/** Every page of a module's list (250 a page, at most 8 pages). */
async function moduleList(mod: CsModule, path: string, params: Record<string, string | string[]>): Promise<unknown[]> {
  const bearer = await moduleToken(mod);
  const out: unknown[] = [];
  for (let page = 1; page <= 8; page++) {
    let json: unknown;
    try {
      json = await request("GET", path, { params: { ...params, per_page: "250", page: String(page) }, bearer });
    } catch (err) {
      if (err instanceof ChurchSuiteRejected) throw new ChurchSuiteUnavailable(err.message);
      throw err;
    }
    const rows = dataArray(json);
    out.push(...rows);
    if (rows.length < 250) break;
  }
  return out;
}

/** The raw rota records for dates between `from` and `to` (YYYY-MM-DD, both included). Mapped in rota.ts. */
export async function getRotaWeek(from: string, to: string): Promise<{
  dates: unknown[];
  servings: unknown[];
  rotas: unknown[];
  ministries: unknown[];
  roles: unknown[];
}> {
  const day = (iso: string, by: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
  const dates = await moduleList("rotas", "/rotas/dates", { serving_after: day(from, -1), serving_before: day(to, 1) });
  const ids = (rows: unknown[], key: string) =>
    [...new Set(rows.map((r) => Number((r as Record<string, unknown>)[key])).filter((n) => Number.isSafeInteger(n) && n > 0))].map(String);
  const dateIds = ids(dates, "id");
  if (!dateIds.length) return { dates, servings: [], rotas: [], ministries: [], roles: [] };
  const rotaIds = ids(dates, "rota_id");
  const [servings, rotas] = await Promise.all([
    moduleList("rotas", "/rotas/servings", { "date_ids[]": dateIds }),
    moduleList("rotas", "/rotas/rotas", { "rota_ids[]": rotaIds }),
  ]);
  const ministryIds = ids(rotas, "ministry_id");
  const [ministries, roles] = ministryIds.length
    ? await Promise.all([
        moduleList("rotas", "/rotas/ministries", { "ids[]": ministryIds }),
        moduleList("rotas", "/rotas/roles", { "ministry_ids[]": ministryIds }),
      ])
    : [[], []];
  return { dates, servings, rotas, ministries, roles };
}

type PersonIds = { contactId: number | null; childId: number | null };

function personFilters(me: PersonIds): Record<string, string>[] {
  return [
    ...(me.contactId ? [{ "contact_ids[]": String(me.contactId) }] : []),
    ...(me.childId ? [{ "child_ids[]": String(me.childId) }] : []),
  ];
}

/** Every rota date between `from` and `to` (YYYY-MM-DD, both included), with its rota and ministry, but not who's on. */
export async function getRotaDates(from: string, to: string): Promise<{ dates: unknown[]; rotas: unknown[]; ministries: unknown[]; roles: unknown[] }> {
  const day = (iso: string, by: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
  const [dates, rotas, ministries, roles] = await Promise.all([
    moduleList("rotas", "/rotas/dates", { serving_after: day(from, -1), serving_before: day(to, 1) }),
    moduleList("rotas", "/rotas/rotas", {}),
    moduleList("rotas", "/rotas/ministries", {}),
    moduleList("rotas", "/rotas/roles", {}),
  ]);
  return { dates, rotas, ministries, roles };
}

/** One person's rota servings, whatever the date. */
export async function getMyServings(me: PersonIds): Promise<unknown[]> {
  return (await Promise.all(personFilters(me).map((f) => moduleList("rotas", "/rotas/servings", f)))).flat();
}

/** One person's dates away that end after `after` (YYYY-MM-DD, not included). */
export async function getUnavailability(me: PersonIds, after: string): Promise<unknown[]> {
  return (await Promise.all(personFilters(me).map((f) => moduleList("rotas", "/rotas/unavailability", { ...f, starts_after: after })))).flat();
}

/** Whether ChurchSuite lets us save dates away: the OAuth App has to allow `rotas.write`. */
export async function canWriteRotas(): Promise<boolean> {
  try {
    await moduleToken("rotasWrite");
    return true;
  } catch {
    return false;
  }
}

/** Saves a date away. `startsAt` and `endsAt` are UTC instants. */
export async function addUnavailability(person: CsPersonRef, startsAt: string, endsAt: string, description: string | null): Promise<unknown> {
  const json = await request("POST", "/rotas/unavailability", {
    body: { person, starts_at: startsAt, ends_at: endsAt, ...(description ? { description } : {}) },
    bearer: await moduleToken("rotasWrite"),
  });
  return dataObject(json);
}

export async function deleteUnavailability(id: number): Promise<void> {
  await request("DELETE", `/rotas/unavailability/${id}`, { bearer: await moduleToken("rotasWrite") });
}

// ── Small groups and event tickets (reads) ──────────────────────────────────

/** Small group memberships: one person's, or one group's. */
export async function getGroupMembers(filter: PersonIds | { groupId: number }): Promise<unknown[]> {
  const filters = "groupId" in filter ? [{ "group_ids[]": String(filter.groupId) }] : personFilters(filter);
  return (await Promise.all(filters.map(async (f) => dataArray(await get("/smallgroups/members", { ...f, per_page: "250" }))))).flat();
}

export async function getGroupRoles(): Promise<unknown[]> {
  return dataArray(await get("/smallgroups/roles", { per_page: "250" }));
}

export async function deleteSmallGroupMember(membershipId: number): Promise<void> {
  await request("DELETE", `/smallgroups/members/${membershipId}`);
}

export async function getEventTickets(eventId: number): Promise<unknown[]> {
  return dataArray(await get("/calendar/tickets", { event_id: String(eventId), per_page: "100" }));
}

export async function getEventSignups(eventId: number): Promise<unknown[]> {
  const out: unknown[] = [];
  for (let page = 1; page <= 4; page++) {
    const rows = dataArray(await get("/calendar/signups", { event_id: String(eventId), status: "active", per_page: "250", page: String(page) }));
    out.push(...rows);
    if (rows.length < 250) break;
  }
  return out;
}

/** Published service plans dated between `from` and `to` (YYYY-MM-DD, both included). Mapped in servicePlan.ts. */
export async function getPlans(from: string, to: string): Promise<unknown[]> {
  const day = (iso: string, by: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
  // "After" and "before" may or may not include the day itself, so ask a day wide and let servicePlan.ts trim.
  return moduleList("planning", "/planning/plans", { status: "published", starts_after: day(from, -1), starts_before: day(to, 1) });
}

/** Every item on one plan, in running order. */
export async function getPlanItems(planId: number): Promise<unknown[]> {
  return moduleList("planning", "/planning/plan_items", { "plan_ids[]": String(planId), order_by: "order:asc" });
}

/** One song arrangement (artist, key, Spotify link), or null if it's gone. */
export async function getSongArrangement(id: number): Promise<unknown | null> {
  return dataObject(await request("GET", `/planning/song_arrangements/${id}`, { bearer: await moduleToken("planning") }));
}

/** Whether a module can be read at all, for the admin connection check. Never throws. */
async function moduleWorks(mod: CsModule, path: string): Promise<boolean> {
  try {
    moduleCached.delete(mod);
    await request("GET", path, { params: { per_page: "1" }, bearer: await moduleToken(mod) });
    return true;
  } catch {
    return false;
  }
}

// ── Connection check (admin) ────────────────────────────────────────────────

export interface ChurchSuiteHealth {
  account: string;
  apiConfigured: boolean;
  signInEnabled: boolean;
  emailSignIn: "admins" | "everyone";
  autoApprove: "all" | "adults" | "none";
  welcomeFlow: boolean;
  /** null when not configured; true when a token was issued and a read worked. */
  apiWorking: boolean | null;
  grantedScopes: string[];
  /** Rotas and Planning use tokens of their own, so either can be off while the rest works. null when not configured. */
  rotasWorking: boolean | null;
  planningWorking: boolean | null;
  /** Whether dates away can be saved (`rotas.write`). */
  datesAwayWorking: boolean | null;
  problem: string | null;
}

export async function checkConnection(): Promise<ChurchSuiteHealth> {
  const base: ChurchSuiteHealth = {
    account: churchSuiteAccount(),
    apiConfigured: churchSuiteConfigured(),
    signInEnabled: churchSuiteSignInEnabled(),
    emailSignIn: emailSignInPolicy(),
    autoApprove: autoApprovePolicy(),
    welcomeFlow: welcomeFlow() !== null,
    apiWorking: null,
    grantedScopes: [],
    rotasWorking: null,
    planningWorking: null,
    datesAwayWorking: null,
    problem: null,
  };
  if (!base.apiConfigured) return base;
  moduleCached.delete("rotasWrite");
  [base.rotasWorking, base.planningWorking, base.datesAwayWorking] = await Promise.all([moduleWorks("rotas", "/rotas/rotas"), moduleWorks("planning", "/planning/plans"), canWriteRotas()]);
  try {
    cached = null;
    await appToken();
    await get("/addressbook/contacts", { per_page: "1" });
    const flow = welcomeFlow();
    if (flow && !(await get(`/addressbook/flows/${flow.flowId}`))) {
      return { ...base, apiWorking: true, grantedScopes: scopesOf(), problem: `Flow ${flow.flowId} wasn't found in ChurchSuite.` };
    }
    return { ...base, apiWorking: true, grantedScopes: scopesOf() };
  } catch (err) {
    return { ...base, apiWorking: false, grantedScopes: scopesOf(), problem: err instanceof Error ? err.message : String(err) };
  }
}

const scopesOf = () => (cached?.scope ?? "").split(/\s+/).filter(Boolean);

// ── Sign in with ChurchSuite (OpenID Connect) ───────────────────────────────

export async function exchangeAuthCode(input: {
  code: string;
  verifier: string;
  redirectUri: string;
}): Promise<string> {
  const client = oauthClient();
  if (!client) throw new ChurchSuiteUnavailable("Sign in with ChurchSuite is not configured.");
  const json = await tokenRequest(client, {
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.verifier,
  });
  const token = typeof json.access_token === "string" ? json.access_token : null;
  if (!token) throw new Error("ChurchSuite returned no access token.");
  return token;
}

/** Who signed in: the OIDC userinfo claims we use. */
export interface CsIdentity {
  sub: string;
  contactId: number | null;
  childId: number | null;
  /** Staff/leaders who also have a ChurchSuite user login. */
  userId: number | null;
  email: string | null;
  emailVerified: boolean;
  givenName: string | null;
  familyName: string | null;
  name: string | null;
}

function claimId(v: unknown): number | null {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function claimStr(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export async function getUserInfo(accessToken: string): Promise<CsIdentity | null> {
  let res: Response;
  try {
    res = await fetch(USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    throw new ChurchSuiteUnavailable(`ChurchSuite userinfo failed: ${String(err)}`);
  }
  if (!res.ok) throw new ChurchSuiteUnavailable(`ChurchSuite userinfo returned ${res.status}`);
  const r = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const sub = claimStr(r?.sub);
  if (!r || !sub) return null;
  return {
    sub,
    contactId: claimId(r.contact_id),
    childId: claimId(r.child_id),
    userId: claimId(r.user_id),
    email: claimStr(r.email)?.toLowerCase() ?? null,
    // Absent means ChurchSuite didn't say; only an explicit false counts against it.
    emailVerified: r.email_verified !== false,
    givenName: claimStr(r.given_name),
    familyName: claimStr(r.family_name),
    name: claimStr(r.name),
  };
}
