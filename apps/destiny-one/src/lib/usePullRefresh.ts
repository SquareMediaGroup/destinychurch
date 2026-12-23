// The refresh spinner is for a pull. A refresh in the background (coming back to
// the app, the cache going stale) must not show it, or the list jumps down by itself.

import { useState } from "react";

export function usePullRefresh(run: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  return {
    refreshing,
    onRefresh: () => {
      setRefreshing(true);
      void run().finally(() => setRefreshing(false));
    },
  };
}
