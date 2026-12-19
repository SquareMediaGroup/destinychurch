// Destiny One — a member's own YouVersion account. Sign-in is OAuth with PKCE
// (our app key is the client id, so it stays here). The member's tokens live on
// their phone; we pass each request on to YouVersion and store nothing.
// https://developers.youversion.com/sign-in-apis

import "server-only";
import { randomUUID } from "node:crypto";
import { D1_HIGHLIGHT_COLORS, isPassageId, type D1Highlight, type D1Note, type D1YouVersionTokens } from "@destiny/shared";
import { OneError } from "@/lib/destinyOne/http";

const HOST = "https://api.youversion.com";
const TIMEOUT_MS = 8000;

/** Must be one of the callback URLs registered for the app key. */
export const redirectUri = () => process.env.YOUVERSION_REDIRECT_URI || "https://destinychurch.vercel.app/api/youversion/callback";

function appKey(): string {
  const key = process.env.YOUVERSION_APP_KEY;
  if (!key) throw new OneError("unavailable", "YouVersion isn't set up yet.");
  return key;
}

export function authorizeUrl({ challenge, state, nonce }: { challenge: string; state: string; nonce: string }): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: appKey(),
    redirect_uri: redirectUri(),
    scope: "openid profile read_notes write_notes",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    require_user_interaction: "true",
  });
  params.append("requested_permissions[]", "highlights");
  return `${HOST}/auth/authorize?${params}`;
}

/** The name and nonce in an ID token we have just been handed by YouVersion itself. */
function claims(idToken: unknown): { name: string | null; nonce: string | null } {
  try {
    const json = JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8")) as { name?: unknown; nonce?: unknown };
    return { name: typeof json.name === "string" ? json.name : null, nonce: typeof json.nonce === "string" ? json.nonce : null };
  } catch {
    return { name: null, nonce: null };
  }
}

async function token(body: Record<string, string>): Promise<D1YouVersionTokens> {
  const res = await fetch(`${HOST}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...body, client_id: appKey() }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  }).catch(() => null);
  const json = (await res?.json().catch(() => null)) as { access_token?: string; refresh_token?: string; expires_in?: number | string; id_token?: string } | null;
  if (!res?.ok || !json?.access_token) {
    if (res) console.error(`⚠️ YouVersion token request returned ${res.status}`);
    throw new OneError("rule_violation", "YouVersion didn't sign you in. Please connect again.");
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? null,
    expiresAt: Date.now() + (Number(json.expires_in) || 3600) * 1000,
    ...claims(json.id_token),
  };
}

export const exchangeCode = (code: string, verifier: string) => token({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirectUri() });
// Their docs don't spell this request out; it is the standard OAuth one.
export const refreshTokens = (refreshToken: string) => token({ grant_type: "refresh_token", refresh_token: refreshToken });

/** One call as the member. Their 401/403 must not look like ours, which would sign them out of Destiny One. */
async function asMember(accessToken: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
  const res = await fetch(`${HOST}/v1${path}`, {
    method: init.method ?? "GET",
    headers: { "X-YVP-App-Key": appKey(), Authorization: `Bearer ${accessToken}`, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  }).catch(() => null);
  if (res?.status === 401 || res?.status === 403) throw new OneError("rule_violation", "YouVersion needs you to connect again.");
  if (res?.status === 204) return null;
  if (!res?.ok) {
    if (res) console.error(`⚠️ YouVersion ${init.method ?? "GET"} ${path.split("?")[0]} returned ${res.status}`);
    throw new OneError("unavailable", "Couldn't reach YouVersion.");
  }
  return res.json().catch(() => null);
}

const passage = (id: string) => {
  if (!isPassageId(id)) throw new OneError("invalid", "That isn't a Bible reference.");
  return id;
};

export async function listHighlights(accessToken: string, bibleId: number, chapterId: string): Promise<D1Highlight[]> {
  const params = new URLSearchParams({ bible_id: String(bibleId), passage_id: passage(chapterId) });
  const json = (await asMember(accessToken, `/highlights?${params}`)) as { data?: { passage_id?: string; color?: string }[] } | null;
  return (json?.data ?? []).flatMap((h) => (h.passage_id && /^[0-9a-f]{6}$/.test(h.color ?? "") ? [{ passageId: h.passage_id, color: h.color as string }] : []));
}

/** A null colour takes the highlight off. */
export async function setHighlight(accessToken: string, bibleId: number, passageId: string, color: string | null): Promise<void> {
  const id = passage(passageId);
  if (color === null) {
    await asMember(accessToken, `/highlights/${id}?bible_id=${bibleId}`, { method: "DELETE" });
    return;
  }
  if (!(D1_HIGHLIGHT_COLORS as readonly string[]).includes(color)) throw new OneError("invalid", "That colour isn't one of YouVersion's.");
  await asMember(accessToken, "/highlights", { method: "POST", body: { request_id: randomUUID(), highlight: { bible_id: bibleId, passage_id: id, color } } });
}

interface YvNote {
  id?: string;
  content?: string;
  passage?: { passage_id?: string } | null;
  created_dt?: string;
}

const toNote = (n: YvNote): D1Note => ({ id: String(n.id), content: n.content ?? "", passageId: n.passage?.passage_id ?? null, createdAt: n.created_dt ?? null });

export async function listNotes(accessToken: string, bibleId: number, chapterId: string): Promise<D1Note[]> {
  const params = new URLSearchParams({ bible_id: String(bibleId), passage_id: passage(chapterId), page_size: "99" });
  const json = (await asMember(accessToken, `/notes?${params}`)) as { data?: YvNote[] } | null;
  return (json?.data ?? []).map(toNote);
}

/** Notes made here are always private. */
export async function addNote(accessToken: string, bibleId: number, passageId: string, content: string): Promise<void> {
  await asMember(accessToken, "/notes", { method: "POST", body: { request_id: randomUUID(), content: noteText(content), status: "private", passage: { bible_id: bibleId, passage_id: passage(passageId) } } });
}

/** Every note the member has, newest page first. */
export async function allNotes(accessToken: string, page?: string): Promise<{ notes: D1Note[]; next: string | null }> {
  const params = new URLSearchParams({ page_size: "50" });
  if (page) params.set("page_token", page);
  const json = (await asMember(accessToken, `/notes?${params}`)) as { data?: YvNote[]; next_page_token?: string | null } | null;
  return { notes: (json?.data ?? []).map(toNote), next: json?.next_page_token ?? null };
}

function noteText(content: string): string {
  const text = content.trim();
  if (!text || text.length > 4000) throw new OneError("invalid", "A note needs between 1 and 4000 characters.");
  return text;
}

export async function editNote(accessToken: string, noteId: string, content: string): Promise<void> {
  await asMember(accessToken, `/notes/${encodeURIComponent(noteId)}`, { method: "PATCH", body: { content: noteText(content) } });
}

export async function deleteNote(accessToken: string, noteId: string): Promise<void> {
  await asMember(accessToken, `/notes/${encodeURIComponent(noteId)}`, { method: "DELETE" });
}
