// The design queue's words and moves. Keep in step with the website's
// lib/designTickets.ts, which decides for itself whether a move is allowed.

import type { Option } from "@/components/form";

export const CATEGORIES: Option[] = [["social", "Social media"], ["print", "Print"], ["apparel", "Apparel"], ["signage", "Signage"], ["web", "Web"], ["video", "Video"], ["other", "Something else"]];

export const STATUS: Record<string, string> = { open: "Needs someone", claimed: "Claimed", in_progress: "Being made", changes_requested: "Changes asked for", delivered: "With the requester", closed: "Finished", cancelled: "Cancelled" };

export const COLUMNS: { title: string; statuses: string[] }[] = [
  { title: "Needs someone", statuses: ["open"] },
  { title: "Being made", statuses: ["claimed", "in_progress", "changes_requested"] },
  { title: "With the requester", statuses: ["delivered"] },
  { title: "Finished", statuses: ["closed", "cancelled"] },
];

/** The moves from each status: the first is the main one. */
export const MOVES: Record<string, [to: string, label: string][]> = {
  open: [["claimed", "Claim it"]],
  claimed: [["in_progress", "Start making it"], ["open", "Put it back"]],
  in_progress: [["delivered", "Send to the requester"]],
  changes_requested: [["in_progress", "Start the changes"]],
  delivered: [["closed", "Finish"], ["changes_requested", "Needs changes"]],
  closed: [],
  cancelled: [],
};
/** Moves the requester is emailed about. */
export const EMAILED = ["claimed", "delivered", "closed", "cancelled"];
