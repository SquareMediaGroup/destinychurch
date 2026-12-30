// Line icons from the Destiny One design (24×24 viewBox, stroked). One
// component so every screen draws them the same way.

import { useWindowDimensions } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

type Shape = { d?: string[]; circles?: [number, number, number][]; rects?: [number, number, number, number, number][] };

const ICONS = {
  // Corner brackets round a T: Select text.
  selectText: { d: ["M4 8V5a1 1 0 0 1 1-1h3", "M16 4h3a1 1 0 0 1 1 1v3", "M20 16v3a1 1 0 0 1-1 1h-3", "M8 20H5a1 1 0 0 1-1-1v-3", "M8.5 9h7", "M12 9v6.5"] },
  back: { d: ["M15 5l-7 7 7 7"] },
  apps: { rects: [[4, 4, 6.5, 6.5, 2], [13.5, 4, 6.5, 6.5, 2], [4, 13.5, 6.5, 6.5, 2], [13.5, 13.5, 6.5, 6.5, 2]] },
  close: { d: ["M6 6l12 12M18 6L6 18"] },
  chevronRight: { d: ["M9 5l7 7-7 7"] },
  chevronDown: { d: ["M6 9l6 6 6-6"] },
  updown: { d: ["M8 10l4-4 4 4M8 14l4 4 4-4"] },
  search: { d: ["M20 20l-3.5-3.5"], circles: [[11, 11, 7]] },
  plus: { d: ["M12 5v14M5 12h14"] },
  mail: { d: ["M3.5 7.5l8.5 6 8.5-6"], rects: [[3, 5, 18, 14, 3]] },
  clock: { d: ["M12 7v5l3.2 2"], circles: [[12, 12, 9]] },
  doc: { d: ["M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z", "M14 3v5h5"] },
  docLines: { d: ["M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z", "M14 3v5h5M9 13h6M9 17h4"] },
  terms: { d: ["M5 4h14v16H5zM9 8h6M9 12h6M9 16h3"] },
  lock: { d: ["M8 11V8a4 4 0 018 0v3"], rects: [[5, 11, 14, 9.5, 2.5]] },
  shield: { d: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"] },
  megaphone: { d: ["M4 10v4h3l7 4V6L7 10z", "M17.5 9a4 4 0 010 6"] },
  pause: { d: ["M9 6v12M15 6v12"] },
  bellOff: { d: ["M6 16V11a6 6 0 019.5-4.9M18 11v5l1.5 2H8", "M10 20a2 2 0 004 0M4 4l16 16"] },
  location: { d: ["M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z"], circles: [[12, 10, 2.4]] },
  heart: { d: ["M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0112 7.3a4.2 4.2 0 017.5 2.6C19.5 15.4 12 20 12 20z"] },
  bell: { d: ["M6 16v-5a6 6 0 0112 0v5l1.5 2h-15z", "M10 20a2 2 0 004 0"] },
  chats: { d: ["M4 11.5c0-4 3.6-7 8-7s8 3 8 7-3.6 7-8 7c-1.1 0-2.2-.2-3.2-.5L4.5 19.5l1.3-3.4A6.6 6.6 0 014 11.5z"] },
  person: { d: ["M5 20a7 7 0 0114 0"], circles: [[12, 8, 4]] },
  people: { d: ["M3.5 19a5.5 5.5 0 0111 0", "M16 14.2a4.5 4.5 0 015 4.8"], circles: [[9, 8, 3.2], [17, 9, 2.5]] },
  sliders: { d: ["M4 7h9M19 7h1M4 17h3M13 17h7"], circles: [[16, 7, 2.6], [10, 17, 2.6]] },
  addPerson: { d: ["M3.5 20a6.5 6.5 0 0113 0M19 8v6M16 11h6"], circles: [[10, 8, 3.5]] },
  check: { d: ["M5 12.5l4.5 4.5L19 7.5"] },
  checks: { d: ["M1.5 12.5l4.5 4.5L15.5 7.5", "M11.5 16l1 1L22 7.5"] },
  alert: { d: ["M12 6.5v7M12 17.5v.01"] },
  help: { d: ["M9.6 9.3a2.5 2.5 0 014.8 1c0 1.7-2.4 2.2-2.4 3.7M12 17v.01"], circles: [[12, 12, 9]] },
  sparkle: { d: ["M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z", "M18.5 16v4M16.5 18h4"] },
  mic: { d: ["M6 11a6 6 0 0012 0M12 17v3.5M9 20.5h6"], rects: [[9, 3.5, 6, 11, 3]] },
  play: { d: ["M8 5.5v13l10.5-6.5z"] },
  music: { d: ["M9.5 17.5V6l10-2v11.5"], circles: [[7, 17.5, 2.5], [17, 15.5, 2.5]] },
  forward: { d: ["M15 7l5 5-5 5", "M20 12H10a6 6 0 00-6 6"] },
  info: { d: ["M12 11v5.5M12 7.5v.01"], circles: [[12, 12, 9]] },
  pin: { d: ["M9 4h6l-1 5 3 3v2H7v-2l3-3z", "M12 14v6"] },
  pencil: { d: ["M4 20h4L19 9l-4-4L4 16z", "M13.5 6.5l4 4"] },
  share: { d: ["M12 3.5v11M8 7.5l4-4 4 4", "M8 11H6.5A1.5 1.5 0 005 12.5v7A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5v-7a1.5 1.5 0 00-1.5-1.5H16"] },
  download: { d: ["M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"] },
  storage: { d: ["M4.5 6.5c0-1.7 3.4-3 7.5-3s7.5 1.3 7.5 3v11c0 1.7-3.4 3-7.5 3s-7.5-1.3-7.5-3z", "M4.5 6.5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3"] },
  alertCircle: { d: ["M12 7.5v5.5M12 16.5v.01"], circles: [[12, 12, 9]] },
  reply: { d: ["M9 7L4 12l5 5", "M4 12h10a6 6 0 016 6"] },
  copy: { d: ["M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"], rects: [[8, 8, 12, 12, 2.5]] },
  flag: { d: ["M5 21V4M5 4h11l-2 4 2 4H5"] },
  archive: { d: ["M5 9v9a2 2 0 002 2h10a2 2 0 002-2V9M10 13h4"], rects: [[3, 4, 18, 5, 1.5]] },
  trash: { d: ["M4 7h16M10 7V4.5h4V7M6.5 7l1 13h9l1-13"] },
  block: { d: ["M5.6 5.6l12.8 12.8"], circles: [[12, 12, 9]] },
  send: { d: ["M12 19V5M6 11l6-6 6 6"] },
  camera: { d: ["M4 8h3l2-2.5h6L17 8h3v11H4z"], circles: [[12, 13, 3.5]] },
  photo: { d: ["M4 16l4.5-5 3.5 4 2.5-3L19 16"], rects: [[3, 4, 18, 16, 3]], circles: [[8, 9, 1.6]] },
  poll: { d: ["M6 20V11M12 20V4M18 20v-6"] },
  calendar: { d: ["M3 9.5h18M8 3v4M16 3v4"], rects: [[3, 5, 18, 16, 3]] },
  wifiOff: { d: ["M4 4l16 16M8.5 16.5a5 5 0 017 0M5 12.5a10 10 0 015-2.6M14 10a10 10 0 015 2.5M2 8.8a15 15 0 015.3-3.3M12 4.5a15 15 0 0110 4.3"], circles: [[12, 20, 0.6]] },
  bolt: { d: ["M13.5 3L5.5 13.5h6L10.5 21l8-10.5h-6z"] },
  boltOff: { d: ["M13.5 3l-3 3.9M8.4 9.6l-2.9 3.9h6L10.5 21l3.6-4.7M16.3 13.3l2.2-2.8h-4.3", "M4 4l16 16"] },
  flip: { d: ["M4.5 11a7.5 7.5 0 0113-4.6L19.5 8.5M19.5 4v4.5H15", "M19.5 13a7.5 7.5 0 01-13 4.6L4.5 15.5M4.5 20v-4.5H9"] },
  more: { circles: [[5.5, 12, 1.1], [12, 12, 1.1], [18.5, 12, 1.1]] },
  // A door with an arrow out of it: Leave group.
  leave: { d: ["M14 4H6a2 2 0 00-2 2v12a2 2 0 002 2h8", "M10 12h10M16.5 8.5L20 12l-3.5 3.5"] },
  // A circle with a tick: Select chats.
  checkCircle: { d: ["M8 12.3l2.8 2.8L16 9.8"], circles: [[12, 12, 9]] },
  // A speech bubble with a dot: Mark as unread.
  unread: { d: ["M20 12.5a7.5 7.5 0 01-11 6.6L4 20l1-4.2A7.5 7.5 0 0113.5 5.1"], circles: [[18.5, 5.5, 2.2]] },
  // A drop of water: baptism.
  drop: { d: ["M12 3.5s6 6.3 6 10.7a6 6 0 01-12 0C6 9.8 12 3.5 12 3.5z"] },
  // Arrows round a circle, back and forward: the player's skip buttons (the seconds are written inside).
  skipBack: { d: ["M8 4.5L4.5 8 8 11.5", "M4.5 8H13a6.5 6.5 0 11-6.5 6.5"] },
  skipForward: { d: ["M16 4.5L19.5 8 16 11.5", "M19.5 8H11a6.5 6.5 0 106.5 6.5"] },
  moon: { d: ["M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z"] },
  bookmark: { d: ["M7 4h10a1 1 0 011 1v15l-6-4-6 4V5a1 1 0 011-1z"] },
  external: { d: ["M9 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-3M13 4h7v7M20 4l-9 9"] },
  // The notes toolbar, after Apple's own symbols for the same things.
  folder: { d: ["M3.5 18V6.5A1.5 1.5 0 015 5h4.2l2 2.3H19A1.5 1.5 0 0120.5 8.8V18a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 18z"] },
  checklist: { d: ["M12 7h8.5M12 17h8.5", "M3.5 7.2l1.9 1.9L9 5"], circles: [[6.2, 17, 2.7]] },
  book: { d: ["M12 6.5c-1.5-1.4-4-2-8.5-2v13c4.5 0 7 .6 8.5 2 1.5-1.4 4-2 8.5-2v-13c-4.5 0-7 .6-8.5 2z", "M12 6.5v13"] },
  highlighter: { d: ["M4.5 21h15", "M8 17l-.3-3.6L15.6 4.2a1.5 1.5 0 012.1-.1l1.4 1.2a1.5 1.5 0 01.1 2.1L11.3 16.5z", "M13.6 6.6l3.6 3.1"] },
  link: { d: ["M10 14a4 4 0 005.7 0l3.2-3.2a4 4 0 00-5.7-5.7L12 6.3", "M14 10a4 4 0 00-5.7 0l-3.2 3.2a4 4 0 005.7 5.7l1.2-1.2"] },
  alignLeft: { d: ["M4 6h16M4 10h10M4 14h16M4 18h10"] },
  alignCenter: { d: ["M4 6h16M7 10h10M4 14h16M7 18h10"] },
  alignRight: { d: ["M4 6h16M10 10h10M4 14h16M10 18h10"] },
  lineUp: { d: ["M5 4h14", "M12 20.5V8M7 13l5-5 5 5"] },
  lineDown: { d: ["M5 20h14", "M12 3.5V16M7 11l5 5 5-5"] },
  quote: { d: ["M4.5 5v14"], rects: [[9, 6.5, 11, 11, 2.5]] },
  bullets: { d: ["M9.5 6h11M9.5 12h11M9.5 18h11"], circles: [[4.5, 6, 0.6], [4.5, 12, 0.6], [4.5, 18, 0.6]] },
  numbers: { d: ["M10.5 6h10M10.5 12h10M10.5 18h10", "M3.8 4.9L5.2 4v4.2", "M3.6 16.1a1.3 1.3 0 112.3 1L3.6 20h2.6"] },
  compose: { d: ["M12 5H6.5A2.5 2.5 0 004 7.5v10A2.5 2.5 0 006.5 20h10a2.5 2.5 0 002.5-2.5V12", "M9.8 14.2l.6-2.9 7.7-7.7 2.3 2.3-7.7 7.7z"] },
  phone: { d: ["M6.5 4h3l1.5 4-2 1.5a11 11 0 005.5 5.5l1.5-2 4 1.5v3a2 2 0 01-2 2A15.5 15.5 0 014.5 6a2 2 0 012-2z"] },
  headphones: { d: ["M4.5 15v-2.5a7.5 7.5 0 0115 0V15"], rects: [[3.5, 14, 4, 6, 1.5], [16.5, 14, 4, 6, 1.5]] },
  // One meaning each: sparkle is DestinyAI, heart is prayer, so nothing else borrows them.
  // Several shapes are from Lucide (ISC licence, lucide.dev).
  star: { d: ["M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"] },
  starOff: { d: ["M8.3 8.6L3 9.6 7.5 14l-1.1 6.2L12 17.3l5.6 2.9-.6-3.4", "M17.9 12.7L21 9.6l-6.2-.9L12 3l-1.5 3", "M4 4l16 16"] },
  unlock: { d: ["M8 11V8a4 4 0 017.8-1.2"], rects: [[5, 11, 14, 9.5, 2.5]] },
  unpin: { d: ["M10.2 4H15l-1 5 3 3v1.5M9.7 9.7L7 12v2h7", "M12 14v6", "M4 4l16 16"] },
  unarchive: { d: ["M5 9v9a2 2 0 002 2h10a2 2 0 002-2V9", "M12 17.5v-5.5M9.5 14l2.5-2.5 2.5 2.5"], rects: [[3, 4, 18, 5, 1.5]] },
  bookmarkCheck: { d: ["M7 4h10a1 1 0 011 1v15l-6-4-6 4V5a1 1 0 011-1z", "M9.3 9.8l2 2 3.5-3.5"] },
  shieldAlert: { d: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", "M12 8v4.5M12 16v.01"] },
  video: { d: ["M16 10.5l5-3v9l-5-3"], rects: [[3, 6, 13, 12, 2.5]] },
  palette: { d: ["M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 011.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"], circles: [[13.5, 6.5, 0.5], [17.5, 10.5, 0.5], [8.5, 7.5, 0.5], [6.5, 12.5, 0.5]] },
  gift: { d: ["M12 8v13", "M19 12v7a2 2 0 01-2 2H7a2 2 0 01-2-2v-7", "M7.5 8a2.5 2.5 0 010-5A4.8 8 0 0112 8a4.8 8 0 014.5-5 2.5 2.5 0 010 5"], rects: [[3, 8, 18, 4, 1]] },
  compass: { d: ["M15.8 8.2l-2 5.6-5.6 2 2-5.6z"], circles: [[12, 12, 9]] },
  hand: { d: ["M18 11V6a2 2 0 00-4 0", "M14 10V4a2 2 0 00-4 0v2", "M10 10.5V6a2 2 0 00-4 0v8", "M18 8a2 2 0 114 0v6a8 8 0 01-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 012.83-2.82L7 15"] },
  giving: { d: ["M11 14h2a2 2 0 100-4h-3c-.6 0-1.1.2-1.4.6L3 16", "M7 20l1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 00-2.75-2.91l-4.2 3.9", "M2 15l6 6", "M19.5 8.5c.7-.7 1.5-1.6 1.5-2.7A2.73 2.73 0 0016 4a2.78 2.78 0 00-5 1.8c0 1.2.8 2 1.5 2.8L16 12z"] },
  baby: { d: ["M9 12v.01M15 12v.01", "M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5", "M19 6.3a9 9 0 011.8 3.9 2 2 0 010 3.6 9 9 0 01-17.6 0 2 2 0 010-3.6A9 9 0 0112 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"] },
  course: { d: ["M21.42 10.922a1 1 0 00-.019-1.838L12.83 5.18a2 2 0 00-1.66 0L2.6 9.08a1 1 0 000 1.832l8.57 3.908a2 2 0 001.66 0z", "M22 10v6", "M6 12.5V16a6 3 0 0012 0v-3.5"] },
} satisfies Record<string, Shape>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color, strokeWidth = 2 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  const s: Shape = ICONS[name];
  const { fontScale } = useWindowDimensions();
  // Small icons grow with the text beside them, but only so far: many sit in round buttons that don't.
  const px = size <= 24 ? size * Math.min(Math.max(fontScale, 1), 1.35) : size;
  return (
    <Svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {s.d?.map((d) => <Path key={d} d={d} />)}
      {s.circles?.map(([cx, cy, r]) => <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}
      {s.rects?.map(([x, y, w, h, rx]) => <Rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={rx} />)}
    </Svg>
  );
}
