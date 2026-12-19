// Destiny One — a member's own YouVersion account (highlights and notes), Bible
// audio and Bible search. Shapes shared by the server and the app.

/** YouVersion's highlight colours: six lowercase hex digits, no "#". */
export const D1_HIGHLIGHT_COLORS = ["fffe79", "5dff79", "00d6ff", "ffc66f", "ff95ef"] as const;

/** Held on the member's phone only; our server passes it on and keeps nothing. */
export interface D1YouVersionTokens {
  accessToken: string;
  refreshToken: string | null;
  /** When the access token stops working (ms since 1970). */
  expiresAt: number;
  name: string | null;
  nonce: string | null;
}

export interface D1Highlight {
  passageId: string;
  color: string;
}

export interface D1Note {
  id: string;
  content: string;
  passageId: string | null;
  createdAt: string | null;
}

export interface D1BibleAudio {
  url: string;
  title: string;
  copyright: string | null;
  /** True when the church's version has no recording and this is the NIV. */
  otherVersion: boolean;
  /** Where each verse starts and ends, for following along. */
  timings: { passageId: string; start: number; end: number }[];
}

export interface D1BibleVideo {
  id: string;
  title: string;
  description: string;
  passageIds: string[];
  /** Seconds. */
  runtime: number;
  thumbnailUrl: string | null;
  url: string;
}

export interface D1BibleVersion {
  id: number;
  abbreviation: string;
  title: string;
}

export interface D1BibleSuggestions {
  queries: string[];
  topics: { name: string; related: string[] }[];
}

export type D1YouVersionRequest =
  | { action: "start"; challenge: string; state: string; nonce: string }
  | { action: "exchange"; code: string; verifier: string }
  | { action: "refresh"; refreshToken: string }
  | { action: "highlights"; accessToken: string; bibleId: number; chapterId: string }
  | { action: "highlight"; accessToken: string; bibleId: number; passageId: string; color: string | null }
  | { action: "notes"; accessToken: string; bibleId: number; chapterId: string }
  | { action: "allNotes"; accessToken: string; page?: string }
  | { action: "editNote"; accessToken: string; noteId: string; content: string }
  | { action: "addNote"; accessToken: string; bibleId: number; passageId: string; content: string }
  | { action: "deleteNote"; accessToken: string; noteId: string };
