// Destiny One — DestinyAI composed layouts: the safety foundation (V2).
//
// The model may output a small layout spec (JSON) made only of the approved
// parts below. This file is the whole contract and the whole defence:
//
//   • the schema (what a part is, how deep and big a layout may be);
//   • a strict validator that DROPS, NEVER REPAIRS: anything outside the
//     schema rejects the whole layout, and the answer falls back to plain text
//     plus the best matching card;
//   • the action allow-list (an action id, never a URL or code) with the
//     labels each action may carry;
//   • the link allow-list (destinytees.uk only; giving opens in Safari);
//   • who may see composed layouts at all (feature flag, age rule, audience).
//
// Pure functions, no React or Supabase, so the server, the app and the tests
// share one copy. docs/destiny-ai-v2-plan.md has the reasoning; guardrail
// numbers below refer to it. Nothing here renders anything: the renderer is a
// later step, and the feature flag is off.

import type { D1EventContent, D1SermonContent } from "./types";

export const LAYOUT_SCHEMA_VERSION = 1;

// ── Limits ──────────────────────────────────────────────────────────────────

export const LAYOUT_LIMITS = {
  maxDepth: 4,
  maxNodes: 40,
  maxChildren: 12,
  maxTextLength: 600,
  maxLabelLength: 40,
  maxListItems: 12,
  maxTableRows: 12,
  maxTableColumns: 4,
  /** Whole spec as JSON, a backstop before anything is parsed deeply. */
  maxJsonLength: 12_000,
} as const;

// ── Style tokens (the only style the model has) ─────────────────────────────

export const GAP_TOKENS = ["small", "medium", "large"] as const;
export const EMPHASIS_TOKENS = ["normal", "strong"] as const;
export type GapToken = (typeof GAP_TOKENS)[number];
export type EmphasisToken = (typeof EMPHASIS_TOKENS)[number];

// ── The parts ───────────────────────────────────────────────────────────────

/** Things the server resolved by id (guardrail 1): the model names an id, never the facts. */
export const CARD_KINDS = ["event", "sermon"] as const;
export type CardKind = (typeof CARD_KINDS)[number];

export type LayoutNode =
  | { type: "stack"; gap?: GapToken; children: LayoutNode[] }
  | { type: "row"; gap?: GapToken; children: LayoutNode[] }
  | { type: "section"; title?: string; children: LayoutNode[] }
  | { type: "divider" }
  | { type: "heading"; text: string; level?: 1 | 2 }
  | { type: "text"; text: string; emphasis?: EmphasisToken }
  | { type: "badge"; text: string }
  | { type: "list"; items: string[]; ordered?: boolean }
  | { type: "table"; columns: string[]; rows: string[][] }
  | { type: "card"; kind: CardKind; ref: string }
  | { type: "button"; label: string; action: LayoutActionCall }
  | { type: "link"; label: string; path: string };

export type LayoutNodeType = LayoutNode["type"];

export const NODE_TYPES: readonly LayoutNodeType[] = [
  "stack", "row", "section", "divider", "heading", "text", "badge", "list", "table", "card", "button", "link",
];

export interface LayoutSpec {
  version: typeof LAYOUT_SCHEMA_VERSION;
  root: LayoutNode;
}

export interface LayoutActionCall {
  /** An id from ACTIONS. */
  id: string;
  /** The server-known thing it acts on (an event or sermon the server fetched for this answer). */
  ref?: string;
}

// ── Actions: an allow-list, never a URL or code (guardrails 2, 3, 4, 7) ─────

export interface ActionDef {
  /** The only wordings a button for this action may carry (checked, case-insensitive, whole label). */
  labels: readonly string[];
  /** Which kind of server-known thing `ref` must name; none means no ref. */
  refKind: CardKind | null;
  /**
   * "api": the app calls the same endpoint as the normal screen with the member's own session.
   * "open": opens a screen inside the app. "external": opens Safari (giving, Apple 3.2.2).
   * An action never sends anything on its own: a write action only runs on the member's tap.
   */
  via: "api" | "open" | "external";
  /** Only shown when the member asked about it (giving). */
  onlyWhenAsked?: "giving";
  /** Not available in the restricted subset (under-18s, group chats). */
  restricted: boolean;
}

export const ACTIONS = {
  "rsvp.going": { labels: ["I'm going", "Going"], refKind: "event", via: "api", restricted: true },
  "rsvp.maybe": { labels: ["Maybe", "I might go"], refKind: "event", via: "api", restricted: true },
  "open.event": { labels: ["View event", "Event details", "See event"], refKind: "event", via: "open", restricted: false },
  "open.sermon": { labels: ["Watch sermon", "View sermon", "See sermon"], refKind: "sermon", via: "open", restricted: false },
  "give.open": { labels: ["Give online", "Give"], refKind: null, via: "external", onlyWhenAsked: "giving", restricted: true },
} as const satisfies Record<string, ActionDef>;

export type ActionId = keyof typeof ACTIONS;
export const ACTION_IDS = Object.keys(ACTIONS) as ActionId[];

// ── Links: destinytees.uk only (guardrail 4) ────────────────────────────────

export const SITE_ORIGIN = "https://destinytees.uk";
const SITE_HOSTS = new Set(["destinytees.uk", "www.destinytees.uk"]);
/** The giving page. Opened in Safari, never inside the app (no payment in the app). */
export const GIVE_PATH = "/give";

/** A site path the model may name: lower-case segments only, no query, fragment, dots or doubled slashes. */
const SITE_PATH = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,3})?$/;

export function isSitePath(path: string): boolean {
  return path.length <= 80 && SITE_PATH.test(path);
}

/** The full URL for an allow-listed site path. */
export function siteUrl(path: string): string {
  return `${SITE_ORIGIN}${path}`;
}

/**
 * Checked again when something is tapped (the spec may be old, or the app
 * tampered with): https, exactly our host, no credentials, no port, a plain path.
 */
export function checkOpenUrl(raw: string): { ok: true; url: string; external: boolean } | { ok: false } {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false };
  }
  if (u.protocol !== "https:" || !SITE_HOSTS.has(u.hostname) || u.username || u.password || u.port) return { ok: false };
  if (u.search || u.hash || !isSitePath(u.pathname)) return { ok: false };
  const path = u.pathname;
  return { ok: true, url: siteUrl(path), external: path === GIVE_PATH || path.startsWith(`${GIVE_PATH}/`) };
}

// ── Text rules ──────────────────────────────────────────────────────────────

// Control characters, bidirectional overrides and zero-width characters: no hidden or reordered text.
// eslint-disable-next-line no-control-regex
const HIDDEN_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/;
/** Any scheme, www., or something that looks like a host name: links only exist as `link` and `button` parts. */
const URLISH =
  /(?:\b[a-z][a-z0-9+.-]{1,20}:\/\/|\b(?:mailto|tel|sms|javascript|data|file|intent|itms-apps?|destinyone)\s*:|\bwww\.|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|uk|io|co|app|dev|ly|me|info|xyz|link|gl|gg|tv|ru|cn|tk|ml|ga|cf|top|click|site|online|store|shop|page|live)\b)/i;
/** An email address or a phone number is a contact detail the model must not place. */
const CONTACT = /[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}|(?:\+?\d[\s()-]?){9,}/i;
/** Words that make something look like a report, block, leave, sign-out, system notice or "this is an AI" line (guardrail 7). */
const RESERVED_LOOK =
  /\b(report|block|unblock|mute|leave|delete|remove|sign\s*out|log\s*out|safeguarding|system|notice|warning|security|verified|official|moderator|admin|this is an ai|ai[- ]generated)\b/i;
/** Urgency, countdowns, guilt (guardrail 6). */
const NUDGE =
  /\b(hurry|last chance|don'?t miss out|act now|limited (?:time|spaces?|places?)|urgent(?:ly)?|before it'?s too late|running out|selling fast|everyone else is|you'?ll regret|let (?:us|them|him|her|god) down|only \d+ (?:spots?|spaces?|places?|seats?|tickets?) (?:left|remaining)|\d+\s*(?:hours?|minutes?|days?)\s*(?:left|remaining|to go)|expires?\b)/i;

function badText(s: string, opts: { reserved: boolean }): string | null {
  if (HIDDEN_CHARS.test(s)) return "hidden or control characters";
  if (URLISH.test(s)) return "a link or address written as text";
  if (CONTACT.test(s)) return "an email address or phone number";
  if (NUDGE.test(s)) return "urgency or pressure wording";
  if (opts.reserved && RESERVED_LOOK.test(s)) return "wording reserved for system and safety controls";
  return null;
}

// ── The validator ───────────────────────────────────────────────────────────

export type LayoutAudience = "full" | "restricted";

export interface LayoutContext {
  /** "restricted" for under-18s and group chats: read-only parts and open.* actions only. */
  audience: LayoutAudience;
  /** Ids the server fetched for THIS answer. A ref outside these is rejected (the model cannot invent or recall one). */
  knownRefs: { event: ReadonlySet<string>; sermon: ReadonlySet<string> };
  /** The member's message was about giving. Only then may `give.open` appear. */
  askedAboutGiving: boolean;
  /** Per-part and per-action kill switches, changeable without an app release (guardrail 9). */
  disabledNodes?: readonly string[];
  disabledActions?: readonly string[];
}

export type LayoutResult = { ok: true; spec: LayoutSpec } | { ok: false; reasons: string[] };

const REF = /^[A-Za-z0-9_.:-]{1,80}$/;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

export function validateLayout(input: unknown, ctx: LayoutContext): LayoutResult {
  const reasons: string[] = [];
  const fail = (path: string, why: string) => {
    if (reasons.length < 10) reasons.push(`${path}: ${why}`);
  };

  let raw: unknown = input;
  if (typeof raw === "string") {
    if (raw.length > LAYOUT_LIMITS.maxJsonLength) return { ok: false, reasons: ["spec: too long"] };
    try {
      raw = JSON.parse(raw);
    } catch {
      return { ok: false, reasons: ["spec: not valid JSON"] };
    }
  }
  try {
    if (JSON.stringify(raw).length > LAYOUT_LIMITS.maxJsonLength) return { ok: false, reasons: ["spec: too long"] };
  } catch {
    return { ok: false, reasons: ["spec: not plain JSON"] };
  }
  if (!isObj(raw)) return { ok: false, reasons: ["spec: not an object"] };
  noExtraKeys(raw, ["version", "root"], "spec", fail);
  if (raw.version !== LAYOUT_SCHEMA_VERSION) fail("spec", `version must be ${LAYOUT_SCHEMA_VERSION}`);

  let count = 0;
  const disabledNodes = new Set(ctx.disabledNodes ?? []);
  const disabledActions = new Set(ctx.disabledActions ?? []);

  const str = (v: unknown, path: string, max: number, opts: { reserved: boolean; min?: number }): string => {
    if (typeof v !== "string") {
      fail(path, "must be text");
      return "";
    }
    const s = v.trim();
    if ((opts.min ?? 1) > s.length) fail(path, "is empty");
    if (s.length > max) fail(path, `is longer than ${max} characters`);
    const bad = badText(s, opts);
    if (bad) fail(path, `contains ${bad}`);
    return s;
  };

  const token = <T extends string>(v: unknown, allowed: readonly T[], path: string): T | undefined => {
    if (v === undefined) return undefined;
    if (typeof v === "string" && (allowed as readonly string[]).includes(v)) return v as T;
    fail(path, `must be one of ${allowed.join(", ")}`);
    return undefined;
  };

  const children = (v: unknown, path: string, depth: number): LayoutNode[] => {
    if (!Array.isArray(v) || v.length === 0) {
      fail(path, "needs at least one child");
      return [];
    }
    if (v.length > LAYOUT_LIMITS.maxChildren) fail(path, `has more than ${LAYOUT_LIMITS.maxChildren} children`);
    return v.slice(0, LAYOUT_LIMITS.maxChildren).map((c, i) => node(c, `${path}[${i}]`, depth + 1));
  };

  const node = (v: unknown, path: string, depth: number): LayoutNode => {
    const bad: LayoutNode = { type: "divider" };
    if (!isObj(v)) {
      fail(path, "not an object");
      return bad;
    }
    if (++count > LAYOUT_LIMITS.maxNodes) {
      if (count === LAYOUT_LIMITS.maxNodes + 1) fail(path, `more than ${LAYOUT_LIMITS.maxNodes} parts`);
      return bad;
    }
    if (depth > LAYOUT_LIMITS.maxDepth) {
      fail(path, `nested deeper than ${LAYOUT_LIMITS.maxDepth}`);
      return bad;
    }
    const type = v.type;
    if (typeof type !== "string" || !(NODE_TYPES as readonly string[]).includes(type)) {
      fail(path, "unknown part");
      return bad;
    }
    if (disabledNodes.has(type)) {
      fail(path, `${type} is switched off`);
      return bad;
    }
    if (ctx.audience === "restricted" && (type === "button" || type === "table")) {
      fail(path, `${type} is not available here`);
      return bad;
    }
    switch (type as LayoutNodeType) {
      case "stack":
      case "row": {
        noExtraKeys(v, ["type", "gap", "children"], path, fail);
        return { type: type as "stack" | "row", gap: token(v.gap, GAP_TOKENS, `${path}.gap`), children: children(v.children, `${path}.children`, depth) };
      }
      case "section": {
        noExtraKeys(v, ["type", "title", "children"], path, fail);
        return { type: "section", title: v.title === undefined ? undefined : str(v.title, `${path}.title`, LAYOUT_LIMITS.maxLabelLength, { reserved: true }), children: children(v.children, `${path}.children`, depth) };
      }
      case "divider": {
        noExtraKeys(v, ["type"], path, fail);
        return { type: "divider" };
      }
      case "heading": {
        noExtraKeys(v, ["type", "text", "level"], path, fail);
        const level = v.level === undefined ? undefined : v.level === 1 || v.level === 2 ? v.level : (fail(`${path}.level`, "must be 1 or 2"), undefined);
        return { type: "heading", text: str(v.text, `${path}.text`, LAYOUT_LIMITS.maxLabelLength * 2, { reserved: true }), level };
      }
      case "text": {
        noExtraKeys(v, ["type", "text", "emphasis"], path, fail);
        return { type: "text", text: str(v.text, `${path}.text`, LAYOUT_LIMITS.maxTextLength, { reserved: false }), emphasis: token(v.emphasis, EMPHASIS_TOKENS, `${path}.emphasis`) };
      }
      case "badge": {
        noExtraKeys(v, ["type", "text"], path, fail);
        return { type: "badge", text: str(v.text, `${path}.text`, 24, { reserved: true }) };
      }
      case "list": {
        noExtraKeys(v, ["type", "items", "ordered"], path, fail);
        if (v.ordered !== undefined && typeof v.ordered !== "boolean") fail(`${path}.ordered`, "must be true or false");
        const items = Array.isArray(v.items) ? v.items : (fail(`${path}.items`, "must be a list"), []);
        if (items.length === 0 || items.length > LAYOUT_LIMITS.maxListItems) fail(`${path}.items`, `needs 1 to ${LAYOUT_LIMITS.maxListItems} items`);
        return {
          type: "list",
          ordered: v.ordered === true ? true : undefined,
          items: items.slice(0, LAYOUT_LIMITS.maxListItems).map((it, i) => str(it, `${path}.items[${i}]`, 200, { reserved: false })),
        };
      }
      case "table": {
        noExtraKeys(v, ["type", "columns", "rows"], path, fail);
        const columns = Array.isArray(v.columns) ? v.columns : (fail(`${path}.columns`, "must be a list"), []);
        const rows = Array.isArray(v.rows) ? v.rows : (fail(`${path}.rows`, "must be a list"), []);
        if (columns.length === 0 || columns.length > LAYOUT_LIMITS.maxTableColumns) fail(`${path}.columns`, `needs 1 to ${LAYOUT_LIMITS.maxTableColumns} columns`);
        if (rows.length === 0 || rows.length > LAYOUT_LIMITS.maxTableRows) fail(`${path}.rows`, `needs 1 to ${LAYOUT_LIMITS.maxTableRows} rows`);
        const cols = columns.slice(0, LAYOUT_LIMITS.maxTableColumns).map((c, i) => str(c, `${path}.columns[${i}]`, 40, { reserved: true }));
        return {
          type: "table",
          columns: cols,
          rows: rows.slice(0, LAYOUT_LIMITS.maxTableRows).map((r, ri) => {
            if (!Array.isArray(r) || r.length !== columns.length) {
              fail(`${path}.rows[${ri}]`, "must have one cell per column");
              return [];
            }
            return r.map((cell, ci) => str(cell, `${path}.rows[${ri}][${ci}]`, 120, { reserved: false, min: 0 }));
          }),
        };
      }
      case "card": {
        noExtraKeys(v, ["type", "kind", "ref"], path, fail);
        const kind = token(v.kind, CARD_KINDS, `${path}.kind`) ?? "event";
        const ref = typeof v.ref === "string" ? v.ref : "";
        if (!REF.test(ref)) fail(`${path}.ref`, "is not an id");
        else if (!ctx.knownRefs[kind].has(ref)) fail(`${path}.ref`, `is not ${kind === "event" ? "an event" : "a sermon"} the server found for this answer`);
        return { type: "card", kind, ref };
      }
      case "button": {
        noExtraKeys(v, ["type", "label", "action"], path, fail);
        const label = str(v.label, `${path}.label`, LAYOUT_LIMITS.maxLabelLength, { reserved: true });
        const action = actionCall(v.action, label, `${path}.action`);
        return { type: "button", label, action };
      }
      case "link": {
        noExtraKeys(v, ["type", "label", "path"], path, fail);
        const label = str(v.label, `${path}.label`, LAYOUT_LIMITS.maxLabelLength, { reserved: true });
        const p = typeof v.path === "string" ? v.path : "";
        if (!isSitePath(p)) fail(`${path}.path`, "is not an allowed destinytees.uk page");
        else if (p === GIVE_PATH || p.startsWith(`${GIVE_PATH}/`)) {
          // Giving has one door, the allow-listed action, so the wording, asked-about and restricted rules apply.
          fail(`${path}.path`, "giving can only be opened with the give action");
        }
        return { type: "link", label, path: p };
      }
    }
  };

  const actionCall = (v: unknown, label: string, path: string): LayoutActionCall => {
    const none: LayoutActionCall = { id: "" };
    if (!isObj(v)) {
      fail(path, "not an object");
      return none;
    }
    noExtraKeys(v, ["id", "ref"], path, fail);
    const id = typeof v.id === "string" ? v.id : "";
    if (!Object.prototype.hasOwnProperty.call(ACTIONS, id)) {
      fail(`${path}.id`, "is not an allowed action");
      return none;
    }
    const def: ActionDef = ACTIONS[id as ActionId];
    if (disabledActions.has(id)) fail(`${path}.id`, `${id} is switched off`);
    if (ctx.audience === "restricted" && def.restricted) fail(`${path}.id`, `${id} is not available here`);
    if (def.onlyWhenAsked === "giving" && !ctx.askedAboutGiving) fail(`${path}.id`, "giving is shown only when the member asked about giving");
    if (!def.labels.some((l) => l.toLowerCase() === label.toLowerCase())) fail(path, `the label must match the action (${def.labels.join(" / ")})`);
    let ref: string | undefined;
    if (def.refKind) {
      ref = typeof v.ref === "string" ? v.ref : "";
      if (!REF.test(ref) || !ctx.knownRefs[def.refKind].has(ref)) fail(`${path}.ref`, `is not ${def.refKind === "event" ? "an event" : "a sermon"} the server found for this answer`);
    } else if (v.ref !== undefined) fail(`${path}.ref`, "this action takes no ref");
    return ref === undefined ? { id } : { id, ref };
  };

  const root = node(raw.root, "root", 1);
  if (reasons.length) return { ok: false, reasons };
  return { ok: true, spec: { version: LAYOUT_SCHEMA_VERSION, root } };
}

function noExtraKeys(obj: Json, allowed: readonly string[], path: string, fail: (path: string, why: string) => void): void {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) fail(path, `has an unexpected field "${k}"`);
}

/** Every event or sermon a spec names, in cards and in button actions, so the server can resolve each one. */
export function layoutRefs(node: LayoutNode, out: { kind: CardKind; ref: string }[] = []): { kind: CardKind; ref: string }[] {
  if (node.type === "card") out.push({ kind: node.kind, ref: node.ref });
  if (node.type === "button" && node.action.ref) {
    const kind = (ACTIONS as Record<string, ActionDef>)[node.action.id]?.refKind;
    if (kind) out.push({ kind, ref: node.action.ref });
  }
  if ("children" in node) for (const c of node.children) layoutRefs(c, out);
  return out;
}

/** An event is named by its slug and series key, joined with a colon (both are plain id characters). */
export function eventRef(slug: string, seriesKey: string): string | null {
  const plain = /^[A-Za-z0-9_.-]{1,38}$/;
  return plain.test(slug) && plain.test(seriesKey) ? `${slug}:${seriesKey}` : null;
}

export function parseEventRef(ref: string): { slug: string; seriesKey: string } | null {
  const i = ref.indexOf(":");
  return i > 0 ? { slug: ref.slice(0, i), seriesKey: ref.slice(i + 1) } : null;
}

/** What a message carries to the app: the validated spec, plus the event and sermon snapshots the server built for it (the model supplies no facts). */
export interface D1ComposedLayout {
  spec: LayoutSpec;
  /** Keyed by ref. */
  cards: Record<string, D1EventContent | D1SermonContent>;
}

/** GET/PUT /api/app/v1/one/composed-layouts: this member's own choice. */
export interface D1ComposedLayoutPrefs {
  /** Switched on by the church, and this member could be shown them if they opted in (or haven't opted out). */
  available: boolean;
  /** Whether they get composed layouts now. */
  enabled: boolean;
  isAdult: boolean;
  /** Under 18 and the church needs a parent or guardian to opt in: the young person can't turn it on themselves. */
  needsGuardian: boolean;
}

// ── Who may see composed layouts (flag, age rule, audience) ─────────────────

/**
 * Who has to consent for an under-18, set by the church. Kai decided
 * (2026-12-18) that the young person can consent themselves, so "self" is the
 * default; the other options stay supported and a setting picks which counts:
 *   "self": the young person's own opt-in counts;
 *   "guardian": only a parent or guardian's opt-in counts;
 *   "either": either counts;
 *   null: under-18s never get composed layouts.
 */
export type MinorConsentRule = "self" | "guardian" | "either" | null;
/** Who actually opted an under-18 in. */
export type ConsentGivenBy = "self" | "guardian";

export interface LayoutAccessInput {
  /** The master switch (d1_settings.composed_layouts_enabled). Off by default. */
  enabled: boolean;
  /** DestinyAI itself must also be on. */
  assistantEnabled: boolean;
  isAdult: boolean;
  /** Whole years, as the app already knows it; under 13 cannot use the app at all. */
  age: number | null;
  /** An adult who turned composed layouts off (18+ is opt-out). */
  adultOptedOut: boolean;
  /** Set when an under-18 (or their parent or guardian) opted in (under-18s are opt-in). Null: never opted in, or withdrawn. */
  minorOptIn: ConsentGivenBy | null;
  minorRule: MinorConsentRule;
  /** Composed layouts are one-to-one only at first; in a group it is the restricted subset. */
  inGroup: boolean;
}

export type LayoutAccess =
  | { allowed: true; audience: LayoutAudience }
  | { allowed: false; reason: "off" | "assistant_off" | "opted_out" | "minor_not_opted_in" | "minor_not_allowed" | "under_minimum_age" };

/**
 * May this *reader* be shown a stored layout? Asked for every person reading a
 * message, not only the one who asked DestinyAI: a group answer is seen by
 * everyone in it. Under-18s only ever see the restricted kind.
 */
export function canViewLayout(access: LayoutAccess, isAdult: boolean, audience: string): boolean {
  return access.allowed && (isAdult || audience === "restricted");
}

export function layoutAccess(i: LayoutAccessInput): LayoutAccess {
  if (!i.enabled) return { allowed: false, reason: "off" };
  if (!i.assistantEnabled) return { allowed: false, reason: "assistant_off" };
  if (i.isAdult) {
    if (i.adultOptedOut) return { allowed: false, reason: "opted_out" };
    return { allowed: true, audience: i.inGroup ? "restricted" : "full" };
  }
  // Under 18: opt-in only, restricted subset always.
  if (i.age !== null && i.age < 13) return { allowed: false, reason: "under_minimum_age" };
  if (!i.minorRule) return { allowed: false, reason: "minor_not_allowed" };
  if (!i.minorOptIn) return { allowed: false, reason: "minor_not_opted_in" };
  const counts = i.minorRule === "either" || i.minorRule === i.minorOptIn;
  if (!counts) return { allowed: false, reason: "minor_not_opted_in" };
  return { allowed: true, audience: "restricted" };
}

// ── The transcript line (guardrail 8) ───────────────────────────────────────

/** What the safeguarding transcript shows for a composed layout, as members saw it. */
export interface LayoutTranscriptEntry {
  messageId: number | null;
  accepted: boolean;
  schemaVersion: number;
  /** The validated spec when accepted; the model's raw output when rejected (so reviewers see what was attempted). */
  spec: unknown;
  /** Why it was rejected. Empty when accepted. */
  reasons: string[];
  audience: LayoutAudience;
  createdAt: string;
}

/** A readable one-line-per-part version of a spec, for the transcript viewer and logs. */
export function describeLayout(node: LayoutNode, indent = 0): string {
  const pad = "  ".repeat(indent);
  switch (node.type) {
    case "stack":
    case "row":
    case "section":
      return [`${pad}${node.type}${node.type === "section" && node.title ? `: ${node.title}` : ""}`, ...node.children.map((c) => describeLayout(c, indent + 1))].join("\n");
    case "divider":
      return `${pad}divider`;
    case "heading":
    case "text":
    case "badge":
      return `${pad}${node.type}: ${node.text}`;
    case "list":
      return `${pad}list: ${node.items.join(" | ")}`;
    case "table":
      return `${pad}table: ${node.columns.join(" | ")} (${node.rows.length} rows)`;
    case "card":
      return `${pad}card: ${node.kind} ${node.ref}`;
    case "button":
      return `${pad}button "${node.label}" -> ${node.action.id}${node.action.ref ? ` ${node.action.ref}` : ""}`;
    case "link":
      return `${pad}link "${node.label}" -> ${siteUrl(node.path)}`;
  }
}
