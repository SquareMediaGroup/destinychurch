// The icons from the design, by what they mean.

import type { ReactNode } from "react";
import type { Station } from "./lib/types.ts";

const paths = {
  lead: <><rect x="3" y="4" width="18" height="6" rx="1.5" /><rect x="3" y="14" width="8" height="6" rx="1.5" /><rect x="15" y="14" width="6" height="6" rx="1.5" /></>,
  sound: <><path d="M6 4v16M12 4v16M18 4v16" /><path d="M4 9h4M10 15h4M16 7h4" strokeWidth="3" /></>,
  screen: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  cameras: <><rect x="2" y="6" width="13" height="12" rx="2" /><path d="M15 11l7-4v10l-7-4z" /></>,
  lights: <><path d="M8 3h8l1 7H7z" /><path d="M6 14l-2 6M12 14v7M18 14l2 6" /></>,
  photography: <><path d="M3 8a2 2 0 0 1 2-2h2.5L9 4h6l1.500 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><circle cx="12" cy="12.500" r="3.500" /></>,
  tick: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  cross: <path d="M6 6l12 12M18 6L6 18" />,
  wait: <><circle cx="12" cy="12" r="8.500" /><path d="M12 7.500V12l3 2" /></>,
  warn: <path d="M12 4l9 16H3zM12 10v4M12 17v.01" />,
  none: <><circle cx="12" cy="12" r="8.500" /><path d="M6 6l12 12" /></>,
  hand: <path d="M8 12V6.500a1.500 1.500 0 0 1 3 0V11m0-5.500a1.500 1.500 0 0 1 3 0V11m0-4a1.500 1.500 0 0 1 3 0v7a6 6 0 0 1-6 6c-3 0-4.500-1.500-6-4l-1.500-2.800c-.6-1.200.9-2.200 1.900-1.200L8 13.500" />,
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  play: <path d="M7 5l12 7-12 7z" />,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="3" />,
  undo: <path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  cue: <path d="M4 6h9M4 12h6M4 18h5M12.500 19.500l1-3.500 6-6 2.500 2.500-6 6z" />,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  people: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.500.8 3.500 2.800 3.500 5.500" /></>,
  phone: <><rect x="7" y="2.500" width="10" height="19" rx="2.500" /><path d="M11 18.500h2" /></>,
  nophotos: <path d="M4 4l16 16M7 6H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h13M11 6h8a2 2 0 0 1 2 2v8" />,
  list: <path d="M4 7l2 2 3-4M4 16l2 2 3-4M13 7h7M13 17h7" />,
  song: <><path d="M9.500 17.500V6L19 4v11.500" /><circle cx="7" cy="17.500" r="2.500" /><circle cx="16.500" cy="15.500" r="2.500" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M6 11a6 6 0 0 0 12 0M12 17v4" /></>,
  book: <path d="M12 6c-2-1.500-5-2-8-1.500V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V4.500C17 4 14 4.500 12 6zM12 6v13.500" />,
  grid: <><rect x="3.500" y="4" width="7" height="7" rx="1.200" /><rect x="13.500" y="4" width="7" height="7" rx="1.200" /><rect x="3.500" y="13" width="7" height="7" rx="1.200" /><rect x="13.500" y="13" width="7" height="7" rx="1.200" /></>,
  gear: <><circle cx="12" cy="12" r="3.200" /><path d="M12 3.500v3M12 17.500v3M3.500 12h3M17.500 12h3M6 6l2.100 2.100M15.900 15.900L18 18M18 6l-2.100 2.100M8.100 15.900L6 18" /></>,
  report: <path d="M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-7" />,
  link: <><rect x="2.500" y="4" width="6" height="5" rx="1" /><rect x="2.500" y="15" width="6" height="5" rx="1" /><rect x="15.500" y="9.500" width="6" height="5" rx="1" /><path d="M8.500 6.500h3v11h-3M11.500 12h4" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 17, className, turn }: { name: IconName; size?: number; className?: string; turn?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} style={{ flex: "none", transform: turn ? `rotate(${turn}deg)` : undefined }}>
      {paths[name]}
    </svg>
  );
}

export const StationIcon = ({ station, size }: { station: Station; size?: number }) => <Icon name={station} size={size} className={`team-${station}`} />;
