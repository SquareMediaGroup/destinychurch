// What can go on a links page, and the fields each part has. Keep in step with
// the website's lib/linkPages/types.ts, which checks everything on save.

import type { Field, Option } from "@/components/form";
import type { IconName } from "@/components/Icon";
import type { Row } from "@/lib/site";
import { AVATAR_SHAPES, BACKGROUND_TYPES, BG_PATTERNS, BUTTON_RADII, BUTTON_SIZES, BUTTON_STYLES, FONT_OPTIONS, HOVER_EFFECTS, ICON_SIZES, PAGE_WIDTHS, SOCIAL_STYLES, SPACINGS, TITLE_SIZES } from "@web/lib/linkPages/theme";

const ALIGN: Option[] = [["left", "Left"], ["center", "Middle"]];
const image = (key: string, label = "Picture"): Field => ({ key, label, type: "image", to: "links/upload" });

export const BLOCKS: Record<string, { label: string; icon: IconName; start: () => Row; fields: (events: Option[]) => Field[] }> = {
  link: {
    label: "Link", icon: "link",
    start: () => ({ title: "", subtitle: "", url: "", icon: "", thumbnail: "", style: "button", highlight: "none", open: "same", bg: "", color: "", align: "theme", hideIcon: false }),
    fields: () => [
      { key: "title", label: "Button text", required: true, max: 80 },
      { key: "subtitle", label: "Smaller line", max: 120 },
      { key: "url", label: "Goes to", required: true, placeholder: "https://… or /whats-on" },
      { key: "style", label: "Looks like", type: "select", required: true, half: true, options: [["button", "A button"], ["featured", "A big picture card"]] },
      { key: "open", label: "Opens", type: "select", required: true, half: true, options: [["same", "In the same tab"], ["new", "In a new tab"], ["popup", "In a pop-up (ChurchSuite)"]] },
      { key: "highlight", label: "Draw the eye", type: "select", required: true, half: true, options: [["none", "No"], ["pulse", "Pulse"], ["shake", "Shake"], ["glow", "Glow"]] },
      { key: "align", label: "Text sits", type: "select", required: true, half: true, options: [["theme", "As the page does"], ...ALIGN] },
      image("thumbnail"),
      { key: "icon", label: "Icon", half: true, hint: "A Material Symbols name, such as event." },
      { key: "hideIcon", label: "No icon", type: "switch", half: true },
      { key: "bg", label: "Button colour", half: true, placeholder: "As the page", hint: "Such as #f58021" },
      { key: "color", label: "Text colour", half: true, placeholder: "As the page" },
    ],
  },
  header: {
    label: "Heading", icon: "heading",
    start: () => ({ text: "", size: "md", align: "center", color: "" }),
    fields: () => [
      { key: "text", label: "Heading", required: true, max: 80 },
      { key: "size", label: "Size", type: "select", required: true, half: true, options: [["sm", "Small"], ["md", "Medium"], ["lg", "Large"]] },
      { key: "align", label: "Sits", type: "select", required: true, half: true, options: ALIGN },
    ],
  },
  text: {
    label: "Text", icon: "page",
    start: () => ({ body: "", align: "center" }),
    fields: () => [{ key: "body", label: "Text", type: "area", rows: 4, required: true, max: 1000 }, { key: "align", label: "Sits", type: "select", required: true, options: ALIGN }],
  },
  image: {
    label: "Picture", icon: "image",
    start: () => ({ url: "", alt: "", link: "", aspect: "auto" }),
    fields: () => [
      { ...image("url"), required: true },
      { key: "alt", label: "What's in it", hint: "Read out to people who can't see it." },
      { key: "link", label: "Goes to", placeholder: "Nowhere" },
      { key: "aspect", label: "Shape", type: "select", required: true, options: [["auto", "As it is"], ["square", "Square"], ["wide", "Wide"], ["portrait", "Tall"]] },
    ],
  },
  divider: {
    label: "Divider", icon: "rule",
    start: () => ({ style: "line" }),
    fields: () => [{ key: "style", label: "Looks like", type: "select", required: true, options: [["line", "A line"], ["dots", "Dots"], ["space", "A gap"]] }],
  },
  event: {
    label: "Event", icon: "calendar",
    start: () => ({ mode: "upcoming", event_identifier: "", event_sequence: null, event_name: "", event_ends_at: "", count: 3, category: "", heading: "" }),
    fields: (events) => [
      { key: "mode", label: "Show", type: "select", required: true, options: [["upcoming", "The next few events"], ["single", "One event"]] },
      { key: "event_identifier", label: "Event", type: "select", required: true, options: events, when: (d) => d.mode === "single" },
      { key: "heading", label: "Heading", when: (d) => d.mode === "upcoming" },
      { key: "count", label: "How many", type: "number", required: true, half: true, hint: "Up to 8", when: (d) => d.mode === "upcoming" },
      { key: "category", label: "Only this category", half: true, when: (d) => d.mode === "upcoming" },
    ],
  },
  embed: {
    label: "Video or map", icon: "play",
    start: () => ({ url: "", title: "", display: "inline" }),
    fields: () => [
      { key: "url", label: "Address", required: true, hint: "YouTube, Vimeo, Spotify, Apple Podcasts, a Google Maps embed or a ChurchSuite form." },
      { key: "title", label: "Title" },
      { key: "display", label: "Shows", type: "select", required: true, options: [["inline", "On the page"], ["popup", "Behind a button"]] },
    ],
  },
  form: {
    label: "Form", icon: "compose",
    start: () => ({ title: "Stay in touch", description: "", fields: [newQuestion("name", "Your name", true), newQuestion("email", "Email address", true)], submitLabel: "Send", successMessage: "Thank you. We'll be in touch soon.", notifyEmail: "", collapsed: true }),
    fields: () => [
      { key: "title", label: "Title", required: true, max: 80 },
      { key: "description", label: "What it's for", type: "area", rows: 2, max: 300 },
      { key: "submitLabel", label: "Button", half: true, max: 30 },
      { key: "notifyEmail", label: "Email each answer to", type: "email", half: true, placeholder: "Nobody" },
      { key: "successMessage", label: "What it says once sent", max: 200 },
      { key: "collapsed", label: "Closed until tapped", type: "switch" },
    ],
  },
};

export const newQuestion = (kind: string, label: string, required: boolean) => ({ id: crypto.randomUUID().slice(0, 8), kind, label, required });
export const QUESTIONS: Option[] = [["name", "Name"], ["email", "Email"], ["phone", "Phone"], ["text", "Short answer"], ["textarea", "Long answer"], ["checkbox", "Tick box"]];

export const SOCIALS: Option[] = [["instagram", "Instagram"], ["facebook", "Facebook"], ["youtube", "YouTube"], ["tiktok", "TikTok"], ["whatsapp", "WhatsApp"], ["x", "X"], ["threads", "Threads"], ["spotify", "Spotify"], ["applepodcasts", "Apple Podcasts"], ["vimeo", "Vimeo"], ["snapchat", "Snapchat"], ["discord", "Discord"], ["telegram", "Telegram"], ["email", "Email"], ["phone", "Phone"], ["website", "Website"]];

export function blockTitle(b: Row): string {
  const d = b.data ?? {};
  return d.title || d.text || d.body?.slice(0, 60) || d.alt || d.event_name || d.heading || (b.type === "event" ? "The next few events" : BLOCKS[b.type]?.label) || b.type;
}

/* The page's look: names like "button.style" are the theme's own fields. */

const words: Record<string, string> = { fill: "Filled", soft: "Soft", hard: "Hard shadow", glass: "Glass", custom: "My own", none: "None", sm: "Small", md: "Medium", lg: "Large", xl: "Extra large", solid: "One colour" };
const list = (values: readonly string[]): Option[] => values.map((v) => [v, words[v] ?? v[0].toUpperCase() + v.slice(1)]);
const pick = (key: string, label: string, values: readonly string[], more: Partial<Field> = {}): Field => ({ key, label, type: "select", required: true, half: true, options: list(values), ...more });
const colour = (key: string, label: string): Field => ({ key, label, type: "colour", half: true });
const fonts = Object.entries(FONT_OPTIONS).map(([k, f]): Option => [k, f.label]);

export const LOOK: [string, Field[]][] = [
  ["Background", [
    pick("background.type", "Kind", BACKGROUND_TYPES, { half: false }),
    { ...colour("background.color", "Colour"), when: (t) => t["background.type"] !== "gradient" },
    { key: "background.gradient", label: "Gradient", type: "area", rows: 2, when: (t) => t["background.type"] === "gradient" },
    { ...image("background.imageUrl"), when: (t) => ["image", "video"].includes(t["background.type"]) },
    { key: "background.videoUrl", label: "Video address", placeholder: "https://….mp4", when: (t) => t["background.type"] === "video" },
    { key: "background.overlay", label: "Darken, 0 to 90", type: "number", half: true, when: (t) => ["image", "video"].includes(t["background.type"]) },
    { key: "background.blur", label: "Blur, 0 to 20", type: "number", half: true, when: (t) => ["image", "video"].includes(t["background.type"]) },
    pick("background.pattern", "Pattern", BG_PATTERNS),
    { key: "background.glow", label: "Destiny glow", type: "switch" },
  ]],
  ["Colours and fonts", [
    colour("text.color", "Text"), colour("text.heading", "Headings"), colour("accent", "Accent"),
    { key: "font.heading", label: "Heading font", type: "select", required: true, half: true, options: fonts },
    { key: "font.body", label: "Text font", type: "select", required: true, half: true, options: fonts },
  ]],
  ["Buttons", [
    pick("button.style", "Style", BUTTON_STYLES), pick("button.radius", "Corners", BUTTON_RADII),
    { key: "button.radiusPx", label: "Corner size, 0 to 40", type: "number", when: (t) => t["button.radius"] === "custom" },
    colour("button.bg", "Button"), colour("button.text", "Button text"), colour("button.shadow", "Shadow"),
    pick("button.size", "Size", BUTTON_SIZES), pick("button.spacing", "Space between", SPACINGS),
    { key: "button.align", label: "Text sits", type: "select", required: true, half: true, options: ALIGN },
    pick("button.hover", "When pointed at", HOVER_EFFECTS),
    { key: "button.showIcons", label: "Icons", type: "switch" }, { key: "button.showArrows", label: "Arrows", type: "switch" },
  ]],
  ["Layout", [
    pick("layout.style", "Top of the page", ["classic", "hero"]),
    { ...image("layout.coverUrl", "Cover picture"), when: (t) => t["layout.style"] === "hero" },
    pick("layout.links", "Links", ["list", "grid"]), pick("layout.width", "Width", PAGE_WIDTHS),
    { key: "profile.align", label: "Name and photo sit", type: "select", required: true, half: true, options: ALIGN },
    pick("profile.titleSize", "Name size", TITLE_SIZES), pick("avatar.shape", "Photo", AVATAR_SHAPES), pick("avatar.size", "Photo size", ICON_SIZES),
    pick("socials.style", "Social icons", SOCIAL_STYLES), pick("socials.size", "Icon size", ICON_SIZES),
    { key: "profile.uppercase", label: "Name in capitals", type: "switch" }, { key: "avatar.ring", label: "Ring round the photo", type: "switch" },
    { key: "profile.showRule", label: "Line under the name", type: "switch" }, { key: "effects.entrance", label: "Fade in", type: "switch" }, { key: "layout.showFooter", label: "Link to the full website", type: "switch" },
  ]],
];

/** The theme's nested values under flat names, and one change put back in place. */
export const flat = (theme: Row): Row => Object.fromEntries(Object.entries(theme).flatMap(([k, v]) => (v && typeof v === "object" ? Object.entries(v as Row).map(([k2, v2]) => [`${k}.${k2}`, v2]) : [[k, v]])));
export function patchTheme(theme: Row, patch: Row): Row {
  const next = structuredClone(theme);
  for (const [name, value] of Object.entries(patch)) {
    const [a, b] = name.split(".");
    if (b) next[a] = { ...next[a], [b]: value ?? "" };
    else next[a] = value;
  }
  next.preset = "custom";
  return next;
}
