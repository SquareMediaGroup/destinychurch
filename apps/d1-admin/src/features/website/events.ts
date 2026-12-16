// The church's events, for anything that points at one.

import { day } from "@/components/kit";
import type { Option } from "@/components/form";
import { useSite, type Row } from "@/lib/site";

export function useChurchEvents(signupOnly = false) {
  const q = useSite<{ events: Row[] }>("events");
  const events = (q.data?.events ?? []).filter((e) => !signupOnly || e.signupUrl);
  return {
    error: q.error,
    events,
    options: events.map((e): Option => [String(e.identifier), `${e.name}, ${day(e.start)}`]),
    find: (identifier: string | null | undefined) => events.find((e) => String(e.identifier) === identifier),
  };
}
