// The card near the top of Chats with YouVersion's verse of the day (their pick;
// we can't choose it). It rests as a slim strip (the reference and one line) and
// a tap morphs it open into their own artwork when we can get it, and otherwise
// the words, in the church's Bible, over one of the bundled landscape photos. Tap
// the open card to read the whole chapter; underneath, send it to a chat, share
// it, or hide the card (also in Appearance). Hidden too when it can't be loaded
// (it's a nicety: no error).

import { useState } from "react";
import { ActionSheetIOS, Alert, Animated, Easing, Image, Platform, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { Icon, type IconName } from "@/components/Icon";
import { animateLayout, reduceMotion } from "@/components/Motion";
import { api } from "@/lib/api";
import { passageUrl } from "@/lib/bible";
import { haptic } from "@/lib/haptics";
import { useVerseOfDayHidden, verseOfDay } from "@/state/verseOfDay";
import { photoFiles } from "@/theme/photoWallpapers";
import { useTheme } from "@/theme/tokens";

/** Photos with a calm middle for words to sit on (assets/wallpapers). */
const PHOTOS = ["clouds", "dusk", "sunrise", "stars", "woodland", "alpine", "valley", "shoreline", "meadow"];
const LAYER = { position: "absolute", top: 0, left: 0, right: 0 } as const;
const SERIF = Platform.OS === "ios" ? "ui-serif" : "serif";

/** Today in the UK, so the card refetches once the day turns over. */
function ukDate(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Short verses are set large; long ones step down so they still fit. */
function verseSize(length: number): number {
  return length <= 90 ? 28 : length <= 170 ? 24 : 20;
}

function hideMenu() {
  haptic.selection();
  const hide = () => {
    animateLayout();
    verseOfDay.setHidden(true);
  };
  const message = "You can turn it back on in Appearance.";
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions({ message, options: ["Hide verse of the day", "Cancel"], cancelButtonIndex: 1 }, (i) => {
      if (i === 0) hide();
    });
  } else {
    Alert.alert("Verse of the day", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Hide", onPress: hide },
    ]);
  }
}

export function VerseOfTheDay() {
  const t = useTheme();
  // The address of artwork that wouldn't load, so our own card stands in.
  const [broken, setBroken] = useState<string | null>(null);
  const hidden = useVerseOfDayHidden();
  const [open, setOpen] = useState(false);
  // 0 is the slim strip, 1 the full card. Both are laid out all along (and
  // measured), so opening is one even change of height with a crossfade.
  const [progress] = useState(() => new Animated.Value(0));
  const [slimHeight, setSlimHeight] = useState(0);
  const [fullHeight, setFullHeight] = useState(0);
  const date = ukDate();
  const votd = useQuery({ queryKey: ["votd", date], queryFn: () => api.verseOfTheDay(), enabled: !hidden, staleTime: 3_600_000, retry: 1 });
  if (hidden || !votd.data) return null;
  const v = votd.data;
  const photo = photoFiles(PHOTOS[Math.floor(Date.parse(date) / 86_400_000) % PHOTOS.length]);
  const size = verseSize(v.text.length);
  const art = v.image && v.image.url !== broken ? v.image : null;
  const reference = [v.reference, v.abbreviation].filter(Boolean).join(" ");
  // The card and Read both open the whole chapter.
  const readChapter = () => router.push({ pathname: "/passage", params: { id: v.passageId.split(".").slice(0, 2).join("."), bible: String(v.bibleId), whole: "1" } });
  const share = () => void Share.share({ message: `${v.text}\n\n${reference}\n${passageUrl(v.passageId, v.bibleId)}` }).catch(() => undefined);

  const toggle = () => {
    haptic.selection();
    setOpen(!open);
    // No spring: it starts and lands softly, with nothing overshooting.
    Animated.timing(progress, { toValue: open ? 0 : 1, duration: reduceMotion() ? 0 : 520, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: false }).start();
  };
  const height = slimHeight && fullHeight ? progress.interpolate({ inputRange: [0, 1], outputRange: [slimHeight, fullHeight] }) : slimHeight || undefined;

  return (
    <View style={{ paddingTop: 10, paddingHorizontal: 16, paddingBottom: 4 }}>
      {/* White on a dimmed photo, so it reads the same in light and dark. */}
      <View style={[{ borderRadius: 24, backgroundColor: "#22262B" }, t.shadow]}>
        <Animated.View style={{ height, borderRadius: 24, overflow: "hidden" }}>
          {/* Sized to the open card throughout, so the photo is uncovered rather than rescaled. */}
          {photo ? <Image source={photo.full} resizeMode="cover" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: fullHeight || "100%" }} /> : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.34)" }]} />
          <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.6)"]} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
          <Animated.View
            onLayout={(e) => setFullHeight(e.nativeEvent.layout.height)}
            pointerEvents={open ? "auto" : "none"}
            accessibilityElementsHidden={!open}
            importantForAccessibility={open ? "auto" : "no-hide-descendants"}
            style={[LAYER, { opacity: progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0, 1] }) }]}
          >
            {art ? (
              // Their picture carries the words, so nothing is laid over it.
              <Pressable onPress={readChapter} accessibilityRole="button" accessibilityLabel={`Verse of the day, ${reference}. ${v.text} Opens the chapter.`} style={({ pressed }) => ({ backgroundColor: "#22262B", opacity: pressed ? 0.85 : 1 })}>
                <Image source={{ uri: art.url }} onError={() => setBroken(art.url)} style={{ width: "100%", aspectRatio: art.width / art.height }} />
                <Text style={{ paddingHorizontal: 20, paddingTop: 12, fontSize: 13, color: "rgba(255,255,255,0.82)" }}>
                  {["Verse of the day", v.reference, art.attribution].filter(Boolean).join(" · ")}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={readChapter}
                accessibilityRole="button"
                accessibilityLabel={`Verse of the day, ${reference}. ${v.text} Opens the chapter.`}
                style={({ pressed }) => ({ padding: 20, paddingBottom: 12, opacity: pressed ? 0.7 : 1 })}
              >
                <Text style={{ fontSize: 13, fontWeight: "500", color: "rgba(255,255,255,0.82)", paddingRight: 44 }}>Verse of the day</Text>
                <Text style={{ fontSize: 18, fontWeight: "700", color: "#FFFFFF", marginTop: 2 }}>{reference}</Text>
                <View style={{ minHeight: 196, justifyContent: "center", paddingVertical: 24 }}>
                  <Text numberOfLines={8} maxFontSizeMultiplier={1.4} style={{ fontFamily: SERIF, fontSize: size, lineHeight: Math.round(size * 1.38), color: "#FFFFFF" }}>
                    {v.text}
                  </Text>
                </View>
              </Pressable>
            )}
            <View style={{ flexDirection: "row", paddingHorizontal: 8, paddingBottom: 12 }}>
              <Action icon="doc" label="Read" onPress={readChapter} />
              <Action icon="send" label="Send" onPress={() => router.push({ pathname: "/share-verse", params: { label: v.reference } })} />
              <Action icon="share" label="Share" onPress={share} />
              <Action icon="more" label="More" onPress={hideMenu} />
            </View>
            <Pressable
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel="Make the verse of the day smaller"
              accessibilityState={{ expanded: true }}
              hitSlop={8}
              style={({ pressed }) => ({ position: "absolute", top: 14, right: 14, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)", transform: [{ rotate: "180deg" }], opacity: pressed ? 0.6 : 1 })}
            >
              <Icon name="chevronDown" size={16} color="#FFFFFF" strokeWidth={2.4} />
            </Pressable>
          </Animated.View>
          <Animated.View
            onLayout={(e) => setSlimHeight(e.nativeEvent.layout.height)}
            pointerEvents={open ? "none" : "auto"}
            accessibilityElementsHidden={open}
            importantForAccessibility={open ? "no-hide-descendants" : "auto"}
            style={[LAYER, { opacity: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 0, 0] }) }]}
          >
            <Pressable
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel={`Verse of the day, ${reference}. ${v.text}`}
              accessibilityState={{ expanded: false }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 20, opacity: pressed ? 0.7 : 1 })}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>{reference}</Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontFamily: SERIF, fontSize: 16, color: "rgba(255,255,255,0.9)" }}>{v.text}</Text>
              </View>
              <Icon name="chevronDown" size={16} color="#FFFFFF" strokeWidth={2.4} />
            </Pressable>
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 6, opacity: pressed ? 0.5 : 1 })}
    >
      <Icon name={icon} size={23} color="#FFFFFF" />
      <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 13, fontWeight: "500", color: "#FFFFFF" }}>{label}</Text>
    </Pressable>
  );
}
