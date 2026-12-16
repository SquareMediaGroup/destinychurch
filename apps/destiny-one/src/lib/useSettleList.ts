// Pull-to-refresh, then straight into another screen: iOS stops moving a list
// that isn't on screen, so the space it opened for the spinner was still there
// on the way back, with everything sitting too low until it was scrolled.
// This puts the list back at the top when its screen comes back.

import { useCallback, useEffect, useRef } from "react";
import { useFocusEffect } from "expo-router";
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent } from "react-native";

/** Spread the result onto the FlatList that has the RefreshControl. */
export function useSettleList<T>(refreshing: boolean) {
  const ref = useRef<FlatList<T>>(null);
  const y = useRef(0);
  const busy = useRef(refreshing);
  useEffect(() => {
    busy.current = refreshing;
  }, [refreshing]);

  useFocusEffect(
    useCallback(() => {
      // Still refreshing: the space is meant to be there, and closes by itself.
      if (y.current < 0 && !busy.current) ref.current?.scrollToOffset({ offset: 0, animated: false });
    }, []),
  );

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    y.current = e.nativeEvent.contentOffset.y;
  }, []);
  return { ref, onScroll, scrollEventThrottle: 16 };
}
