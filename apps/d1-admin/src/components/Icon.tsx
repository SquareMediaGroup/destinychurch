// Stroke icons from the design canvas (24px grid, round caps). Decorative by
// default; give `label` when the icon is the only thing saying what it is.

const PATHS = {
  copy: "M9 9h11v11H9zM15 9V4H4v11h5",
  smile: "M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 14a4.5 4.5 0 007 0M9 9.5h.01M15 9.5h.01",
  chat: "M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z",
  megaphone: "M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1zM15 9a4 4 0 010 6M18 6a8 8 0 010 12",
  flag: "M5 21V4M5 4h12l-2.5 4.5L17 13H5",
  personAdd: "M16 21a7 7 0 00-14 0M9 12a4 4 0 100-8 4 4 0 000 8zM19 8v6M16 11h6",
  pause: "M12 21a9 9 0 100-18 9 9 0 000 18zM10 9v6M14 9v6",
  people: "M15 21a6 6 0 00-12 0M9 12a4 4 0 100-8 4 4 0 000 8zM21 21a5 5 0 00-4.5-5M15.5 4.3a4 4 0 010 7.4",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
  inbox: "M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5",
  sliders: "M4 7h10M18 7h2M4 17h4M12 17h8M16 9.6a2.6 2.6 0 100-5.2 2.6 2.6 0 000 5.2zM10 19.6a2.6 2.6 0 100-5.2 2.6 2.6 0 000 5.2z",
  compose: "M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-3.5-3.5",
  x: "M6 6l12 12M18 6L6 18",
  chevronDown: "M6 9l6 6 6-6",
  sidebar: "M5.5 4h13A2.5 2.5 0 0121 6.5v11a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5v-11A2.5 2.5 0 015.5 4zM15 4v16",
  bellOff: "M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0M3 3l18 18",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  reply: "M9 14L4 9l5-5M4 9h11a5 5 0 015 5v6",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  plus: "M12 5v14M5 12h14",
  send: "M12 19V5M5 12l7-7 7 7",
  file: "M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5",
  check: "M5 12l5 5 9-10",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 018 0v4",
  unlock: "M6 11h12v10H6zM8 11V7a4 4 0 017.500-2",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
  sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4",
  church: "M12 2v6M10 4h4M5 21V13l7-5 7 5v8zM10 21v-4a2 2 0 014 0v4",
  globe: "M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9c-3-3-3.5-6-3.5-9S9 6 12 3z",
  bag: "M5 8h14l1 13H4zM9 8V6a3 3 0 016 0v2",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  chevronLeft: "M15 6l-6 6 6 6",
  chevronRight: "M9 6l6 6-6 6",
  truck: "M3 6h11v10H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z",
  pencil: "M4 20l1-5L16 4l4 4L9 19zM13 7l4 4",
  page: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3",
  link: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1",
  play: "M12 21a9 9 0 100-18 9 9 0 000 18zM10 8.5l5.5 3.5-5.5 3.5z",
  book: "M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14",
  heart: "M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z",
  box: "M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9.5h.01",
  music: "M9 18a3 3 0 11-6 0 3 3 0 016 0zM21 16a3 3 0 11-6 0 3 3 0 016 0zM9 18V6l12-2v12",
  chart: "M5 20V11M12 20V4M19 20v-6",
  pulse: "M3 12h4l3-7 4 14 3-7h4",
  refresh: "M20 11a8 8 0 00-14.5-4M4 4v4h4M4 13a8 8 0 0014.5 4M20 20v-4h-4",
  briefcase: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  folder: "M3 6h6l2 2h10v11H3z",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.500 1.200-1.500 2.500M12 17h.01",
  pin: "M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 12.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  arrowUpRight: "M7 17L17 7M8 7h9v9",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  phone: "M7 2h10v20H7zM11 18h2",
  redirect: "M4 7h12a4 4 0 010 8H8M12 11l-4 4 4 4",
  star: "M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.3L12 17l-5.6 3.2 1.2-6.3L3 9.6l6.3-.8z",
  card: "M3 6h18v12H3zM3 10h18",
  chevronUp: "M6 15l6-6 6 6",
  sparkle: "M11 4l1.9 5.1L18 11l-5.1 1.9L11 18l-1.9-5.1L4 11l5.1-1.9zM18.5 16v4M16.5 18h4",
  forward: "M15 14l5-5-5-5M20 9H9a5 5 0 00-5 5v6",
  checklist: "M11 6h9M11 12h9M11 18h9M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17",
  heading: "M6 4v16M18 4v16M6 12h12",
  rule: "M4 12h16",
  course: "M12 5l10 5-10 5L2 10zM6 12.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-3.5M22 10v6",
  idCard: "M3 5h18v14H3zM9 12a2 2 0 100-4 2 2 0 000 4zM6 16a3 3 0 016 0M15 10h3M15 14h3",
  tap: "M6 8.3a7.4 7.4 0 010 7.4M9.5 6.2a11.8 11.8 0 010 11.6M12.9 4.1a15.9 15.9 0 010 15.8",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 17, stroke = 1.9, label, color }: { name: IconName; size?: number; stroke?: number; label?: string; color?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? "currentColor"}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flex: "none" }}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
