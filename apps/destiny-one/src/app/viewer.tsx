// Photo viewer: tap a photo in a chat (or in Group info → Photos and files).
// Full screen on black, like Photos: pinch or double-tap to zoom, swipe
// sideways through every photo in that chat, swipe down to close, tap to hide
// or show the bars. Save adds it to Photos; Share opens the share sheet.
//
// The photos come from the cache (src/lib/queries.ts): the chat's messages
// plus anything older loaded in Photos and files. So the viewer opens
// instantly and pages through whatever has been loaded. Links are
// signed and short-lived, so one that has expired is swapped for a fresh one
// as it comes on screen.
//
// Params: groupId, messageId (the photo to open on).

import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, FlatList, Image, PanResponder, Platform, Pressable, ScrollView, StatusBar, Text, View, useWindowDimensions, type GestureResponderEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signedUrlNeedsRefresh } from "@destiny/shared";
import { withChatLock } from "@/components/ChatLockGate";
import { Icon, type IconName } from "@/components/Icon";
import { reduceMotion, springs } from "@/components/Motion";
import { clock, dayLabel } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { SaveRefusedError, downloadAttachment, isPhoto, savePhoto, shareFile, type Photo } from "@/lib/media";
import { useGroupMedia, useMessages } from "@/lib/queries";
import { refreshAttachmentUrls } from "@/lib/useConversation";
import { FITTED, MAX_ZOOM, fittedSize, settle, zoomAbout, type Zoom } from "@/lib/zoom";
import { noteLoaded } from "@/state/dataSettings";
import { errorMessage } from "@/state/session";

const DOUBLE_TAP_ZOOM = 2.5;
const DOUBLE_TAP_MS = 260;
const DISMISS_DISTANCE = 120;

export default withChatLock(Viewer);

function Viewer() {
  const { groupId, messageId } = useLocalSearchParams<{ groupId: string; messageId: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // The chat's photos plus any older ones loaded in Group info → Photos and files, in order.
  const messages = useMessages(groupId).data?.messages;
  const media = useGroupMedia(groupId, { fetch: false }).data?.messages;
  const photos = useMemo(() => {
    const byId = new Map<number, Photo>();
    for (const m of [...(media ?? []), ...(messages ?? [])]) if (isPhoto(m)) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => a.id - b.id);
  }, [messages, media]);
  const startIndex = Math.max(0, photos.findIndex((p) => p.id === Number(messageId)));
  const [index, setIndex] = useState(startIndex);
  const [chrome, setChrome] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const [busy, setBusy] = useState<"save" | "share" | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Swipe down to close: the photo follows the finger and the black fades.
  // Not while zoomed in, where a downward drag pans the photo instead.
  const [drag] = useState(() => new Animated.Value(0));
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => !zoomed && g.dy > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > DISMISS_DISTANCE || g.vy > 1.2) {
            haptic.tick();
            router.back();
          } else if (reduceMotion()) drag.setValue(0);
          else Animated.spring(drag, { toValue: 0, ...springs.enter, useNativeDriver: true }).start();
        },
      }),
    [zoomed, drag],
  );
  const backdrop = drag.interpolate({ inputRange: [0, 300], outputRange: [1, 0.2], extrapolate: "clamp" });

  const current = photos[index];

  // A link that has expired (cached chats outlive them) gets swapped as the photo comes on screen.
  useEffect(() => {
    if (current && (!current.attachment.url || signedUrlNeedsRefresh(current.attachment.url))) void refreshAttachmentUrls(groupId, [current]);
  }, [current, groupId]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function act(kind: "save" | "share") {
    if (!current?.attachment.url || busy) return;
    setBusy(kind);
    try {
      const file = await downloadAttachment(current.attachment.url, current.attachment.id, current.attachment.mimeType);
      if (kind === "share") await shareFile(file, current.attachment.mimeType);
      else if ((await savePhoto(file, current.attachment.mimeType)) === "saved") {
        haptic.success();
        setToast("Saved to Photos");
      }
    } catch (err) {
      haptic.error();
      setToast(err instanceof SaveRefusedError ? err.message : errorMessage(err, kind === "save" ? "Couldn't save the photo." : "Couldn't share the photo."));
    } finally {
      setBusy(null);
    }
  }

  if (!current) {
    // Deleted while open, or nothing cached: there's nothing to show.
    return (
      <View style={{ flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center", gap: 16 }}>
        <Text style={{ color: "#FFF", fontSize: 17 }}>This photo isn&apos;t available.</Text>
        <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={10}>
          <Text style={{ color: "#FFF", fontSize: 17, fontWeight: "600" }}>Close</Text>
        </Pressable>
      </View>
    );
  }

  const who = current.mine ? "You" : current.sender?.displayName ?? "Former member";

  return (
    <View style={{ flex: 1 }}>
      <StatusBar hidden={!chrome} barStyle="light-content" animated />
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#000", opacity: backdrop }} />
      <Animated.View style={{ flex: 1, transform: [{ translateY: drag }] }} {...pan.panHandlers}>
        <FlatList
          data={photos}
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed}
          initialScrollIndex={startIndex}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(p) => String(p.id)}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            const next = Math.round(e.nativeEvent.contentOffset.x / width);
            if (next !== index) {
              haptic.selection();
              setIndex(next);
            }
          }}
          renderItem={({ item }) => (
            <ZoomablePhoto
              photo={item}
              width={width}
              height={height}
              onTap={() => setChrome((c) => !c)}
              onZoomChange={setZoomed}
            />
          )}
        />
      </Animated.View>

      {/* Photos run edge to edge; the bars keep their buttons clear of the side
          status bar and camera on iPhone Duo. */}
      {chrome ? (
        <>
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: insets.top + 6, paddingLeft: insets.left + 12, paddingRight: insets.right + 12, paddingBottom: 10, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "rgba(0,0,0,0.45)" }}>
            <BarButton icon="close" label="Close" onPress={() => router.back()} />
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text numberOfLines={1} style={{ color: "#FFF", fontSize: 16, fontWeight: "600" }}>{who}</Text>
              <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 13 }}>
                {dayLabel(current.createdAt)}, {clock(current.createdAt)}
                {photos.length > 1 ? `  ·  ${index + 1} of ${photos.length}` : ""}
              </Text>
            </View>
            <View style={{ width: 44 }} />
          </View>
          <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, paddingBottom: insets.bottom + 10, paddingTop: 10, paddingLeft: insets.left + 24, paddingRight: insets.right + 24, flexDirection: "row", justifyContent: "space-between", backgroundColor: "rgba(0,0,0,0.45)" }}>
            <BarButton icon="share" label="Share" busy={busy === "share"} onPress={() => void act("share")} />
            <BarButton icon="download" label="Save to Photos" busy={busy === "save"} onPress={() => void act("save")} />
          </View>
        </>
      ) : null}

      {toast ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 84, alignItems: "center" }}>
          <Text style={{ overflow: "hidden", borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: "rgba(40,40,40,0.92)", color: "#FFF", fontSize: 14, maxWidth: 320, textAlign: "center" }}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}

function BarButton({ icon, label, onPress, busy }: { icon: IconName; label: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
      {busy ? <ActivityIndicator color="#FFF" /> : <Icon name={icon} size={22} color="#FFF" strokeWidth={2} />}
    </Pressable>
  );
}

interface ZoomableProps {
  photo: Photo;
  width: number;
  height: number;
  onTap: () => void;
  onZoomChange: (zoomed: boolean) => void;
}

/** A single tap waits out the double-tap window before it counts. */
function useTaps(onTap: () => void, onDoubleTap: (e: GestureResponderEvent) => void) {
  const lastTap = useRef(0);
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (single.current) clearTimeout(single.current);
  }, []);

  return (e: GestureResponderEvent) => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      if (single.current) clearTimeout(single.current);
      haptic.selection();
      onDoubleTap(e);
      return;
    }
    lastTap.current = now;
    single.current = setTimeout(onTap, DOUBLE_TAP_MS);
  };
}

/** One photo. Pinch to zoom, or double tap to toggle between fitted and 2.5×. */
function ZoomablePhoto(props: ZoomableProps) {
  // Android's scroll view can't zoom. A turn of the phone starts again from fitted.
  return Platform.OS === "android" ? <PinchPhoto key={`${props.width}x${props.height}`} {...props} /> : <ScrollPhoto {...props} />;
}

function PhotoImage({ photo, width, height, onSize }: Pick<ZoomableProps, "photo" | "width" | "height"> & { onSize?: (size: { width: number; height: number }) => void }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {photo.attachment.url ? (
        <Image accessibilityIgnoresInvertColors
          source={{ uri: photo.attachment.url }}
          style={{ width, height }}
          resizeMode="contain"
          onLoad={(e) => {
            setLoaded(true);
            onSize?.(e.nativeEvent.source);
            noteLoaded(photo.attachment, photo.mine);
          }}
        />
      ) : (
        <View style={{ width, height }} />
      )}
      {!loaded ? <ActivityIndicator color="#FFF" style={{ position: "absolute", top: height / 2 - 10, left: width / 2 - 10 }} /> : null}
    </>
  );
}

const photoLabel = (photo: Photo) => `Photo from ${photo.mine ? "you" : photo.sender?.displayName ?? "a former member"}. Double tap to zoom.`;

/** Where a pinched photo is: the numbers, what's on screen, and where the fingers started. */
interface Pinch {
  zoom: Zoom;
  start: { zoom: Zoom; fingers: number; x: number; y: number; spread: number } | null;
  scale: Animated.Value;
  x: Animated.Value;
  y: Animated.Value;
}

function pinchGestures(pinch: Pinch, size: { width: number; height: number } | null, width: number, height: number, onZoomChange: (zoomed: boolean) => void) {
  const screen = { width, height };
  const fitted = fittedSize(size, screen);
  const show = (z: Zoom) => {
    pinch.zoom = z;
    pinch.scale.setValue(z.scale);
    pinch.x.setValue(z.x);
    pinch.y.setValue(z.y);
  };
  const glideTo = (z: Zoom) => {
    if (reduceMotion()) show(z);
    else {
      pinch.zoom = z;
      for (const key of ["scale", "x", "y"] as const) Animated.spring(pinch[key], { toValue: z[key], ...springs.enter, useNativeDriver: true }).start();
    }
    onZoomChange(z.scale > 1.05);
  };
  const read = (e: GestureResponderEvent) => {
    const [a, b] = e.nativeEvent.touches;
    const p = (t: typeof a) => ({ x: t.pageX - width / 2, y: t.pageY - height / 2 });
    if (!a) return null;
    if (!b) return { ...p(a), fingers: 1, spread: 0 };
    const [m, n] = [p(a), p(b)];
    return { x: (m.x + n.x) / 2, y: (m.y + n.y) / 2, fingers: 2, spread: Math.hypot(m.x - n.x, m.y - n.y) };
  };
  const begin = (e: GestureResponderEvent) => {
    const t = read(e);
    pinch.start = t ? { zoom: pinch.zoom, ...t } : null;
  };
  const end = () => {
    pinch.start = null;
    const z = settle(pinch.zoom, fitted, screen);
    glideTo(z.scale > 1.05 ? z : FITTED);
  };
  const pan = PanResponder.create({
    onStartShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length === 2,
    onMoveShouldSetPanResponderCapture: (e, g) => e.nativeEvent.touches.length === 2 || (pinch.zoom.scale > 1 && Math.hypot(g.dx, g.dy) > 4),
    onPanResponderGrant: (e) => {
      begin(e);
      onZoomChange(true); // holds the list still while fingers are down
    },
    onPanResponderMove: (e) => {
      const t = read(e);
      const s = pinch.start;
      if (!t) return;
      // A finger came down or lifted: carry on from here, with no jump.
      if (!s || s.fingers !== t.fingers) return begin(e);
      const scale = t.fingers === 2 && s.spread > 0 ? (s.zoom.scale * t.spread) / s.spread : s.zoom.scale;
      show(settle(zoomAbout(s.zoom, scale, s, t), fitted, screen));
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: end,
    onPanResponderTerminate: end,
  });
  const toggle = (e: GestureResponderEvent) => {
    if (pinch.zoom.scale > 1.05) return glideTo(FITTED);
    const at = { x: e.nativeEvent.pageX - width / 2, y: e.nativeEvent.pageY - height / 2 };
    glideTo(settle(zoomAbout(pinch.zoom, DOUBLE_TAP_ZOOM, at), fitted, screen));
  };
  return { pan, toggle };
}

/** Android: our own pinch and drag. One finger on a fitted photo is left to the list (swipe) and the viewer (close). */
function PinchPhoto({ photo, width, height, onTap, onZoomChange }: ZoomableProps) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [pinch] = useState<Pinch>(() => ({ zoom: FITTED, start: null, scale: new Animated.Value(1), x: new Animated.Value(0), y: new Animated.Value(0) }));

  // The list can swipe again if this photo goes away while zoomed in.
  useEffect(() => () => {
    if (pinch.zoom.scale > 1) onZoomChange(false);
  }, [pinch, onZoomChange]);

  const gestures = useMemo(() => pinchGestures(pinch, size, width, height, onZoomChange), [pinch, size, width, height, onZoomChange]);
  const tap = useTaps(onTap, gestures.toggle);

  return (
    <View style={{ width, height, overflow: "hidden" }} {...gestures.pan.panHandlers}>
      <Pressable onPress={tap} accessibilityRole="image" accessibilityLabel={photoLabel(photo)}>
        <Animated.View style={{ transform: [{ translateX: pinch.x }, { translateY: pinch.y }, { scale: pinch.scale }] }}>
          <PhotoImage photo={photo} width={width} height={height} onSize={setSize} />
        </Animated.View>
      </Pressable>
    </View>
  );
}

/** iPhone: the native scroll view does the zooming. */
function ScrollPhoto({ photo, width, height, onTap, onZoomChange }: ZoomableProps) {
  const [scale, setScale] = useState(1);
  const tap = useTaps(onTap, () => {
    const next = scale > 1.05 ? 1 : DOUBLE_TAP_ZOOM;
    setScale(next);
    onZoomChange(next > 1);
  });

  function zoomEnded(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const z = e.nativeEvent.zoomScale ?? 1;
    setScale(z);
    onZoomChange(z > 1.05);
  }

  return (
    <ScrollView
      style={{ width, height }}
      contentContainerStyle={{ width, height, alignItems: "center", justifyContent: "center" }}
      maximumZoomScale={MAX_ZOOM}
      minimumZoomScale={1}
      zoomScale={scale}
      bouncesZoom
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      onScrollEndDrag={zoomEnded}
      onMomentumScrollEnd={zoomEnded}
    >
      <Pressable onPress={tap} accessibilityRole="image" accessibilityLabel={photoLabel(photo)}>
        <PhotoImage photo={photo} width={width} height={height} />
      </Pressable>
    </ScrollView>
  );
}
