// Sermons someone has saved to come back to (Library → Saved), on this phone.

import { memberStore } from "@/state/memberStore";

/** Video or podcast episode ids, latest first. */
const store = memberStore<{ ids: string[] }>("d1.savedSermons.v1", { ids: [] }, { backedUp: true });

export const useSavedSermons = () => store.use().ids;
export const forgetSavedSermons = store.forget;

export function toggleSaved(id: string): void {
  void store.update(({ ids }) => ({ ids: ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids] }));
}
