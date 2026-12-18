// Pull-to-refresh, then straight into another screen: iOS stops moving a list
// that isn't on screen, so the space it opened for the spinner was still there
// on the way back, with everything sitting too low until it was scrolled.
// This puts the list back at the top when its screen comes back.

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { Animated, type FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

/**
 * Spread the result onto the FlatList that has the RefreshControl. Pass
 * `scrollY` (an Animated.FlatList) to also drive it from the scroll offset on
 * the native driver, e.g. for ScrollEdgeBlur.
 */
export function useSettleList<T>(refreshing: boolean, scrollY?: Animated.Value) {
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

  const track = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    y.current = e.nativeEvent.contentOffset.y;
  }, []);
  const onScroll = useMemo(
    // eslint-disable-next-line react-hooks/refs -- Animated.event only keeps `track`; the ref is read in scroll events, never during render
    () => (scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: track }) : track),
    [scrollY, track],
  );
  return { ref, onScroll, scrollEventThrottle: 16 };
}
