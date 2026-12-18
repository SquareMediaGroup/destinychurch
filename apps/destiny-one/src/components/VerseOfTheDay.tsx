// The card near the top of Chats with YouVersion's verse of the day (their pick;
// we can't choose it), in the church's Bible: the words in a serif face over one
// of the bundled landscape photos, a different one each day. Tap it to read the
// whole passage; underneath, send it to a chat, share it, or hide the card (also
// in Appearance). Read opens the whole chapter. Hidden too when it can't be loaded (it's a nicety: no error).

import { ActionSheetIOS, Alert, Image, Platform, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { Icon, type IconName } from "@/components/Icon";
import { animateLayout } from "@/components/Motion";
import { api } from "@/lib/api";
import { passageUrl } from "@/lib/bible";
import { haptic } from "@/lib/haptics";
import { useVerseOfDayHidden, verseOfDay } from "@/state/verseOfDay";
import { photoFiles } from "@/theme/photoWallpapers";
import { useTheme } from "@/theme/tokens";

/** Photos with a calm middle for words to sit on (assets/wallpapers). */
const PHOTOS = ["clouds", "dusk", "sunrise", "stars", "woodland", "alpine", "valley", "shoreline", "meadow"];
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
  const hidden = useVerseOfDayHidden();
  const date = ukDate();
  const votd = useQuery({ queryKey: ["votd", date], queryFn: () => api.verseOfTheDay(), enabled: !hidden, staleTime: 3_600_000, retry: 1 });
  if (hidden || !votd.data) return null;
  const v = votd.data;
  const photo = photoFiles(PHOTOS[Math.floor(Date.parse(date) / 86_400_000) % PHOTOS.length]);
  const size = verseSize(v.text.length);
  const reference = [v.reference, v.abbreviation].filter(Boolean).join(" ");
  const open = () => router.push({ pathname: "/passage", params: { id: v.passageId, bible: String(v.bibleId), votd: "1" } });
  // Read is the whole chapter; tapping the card is just the verse.
  const readChapter = () => router.push({ pathname: "/passage", params: { id: v.passageId.split(".").slice(0, 2).join("."), bible: String(v.bibleId), whole: "1" } });
  const share = () => void Share.share({ message: `${v.text}\n\n${reference}\n${passageUrl(v.passageId, v.bibleId)}` }).catch(() => undefined);

  return (
    <View style={{ paddingTop: 10, paddingHorizontal: 16, paddingBottom: 4 }}>
      {/* White on a dimmed photo, so it reads the same in light and dark. */}
      <View style={[{ borderRadius: 24, backgroundColor: "#22262B" }, t.shadow]}>
        <View style={{ borderRadius: 24, overflow: "hidden" }}>
          {photo ? <Image source={photo.full} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} /> : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.34)" }]} />
          <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.6)"]} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
          <Pressable
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={`Verse of the day, ${reference}. ${v.text} Opens the passage.`}
            style={({ pressed }) => ({ padding: 20, paddingBottom: 12, opacity: pressed ? 0.7 : 1 })}
          >
            <Text style={{ fontSize: 13, fontWeight: "500", color: "rgba(255,255,255,0.82)" }}>Verse of the day</Text>
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#FFFFFF", marginTop: 2 }}>{reference}</Text>
            <View style={{ minHeight: 196, justifyContent: "center", paddingVertical: 24 }}>
              <Text numberOfLines={8} maxFontSizeMultiplier={1.4} style={{ fontFamily: SERIF, fontSize: size, lineHeight: Math.round(size * 1.38), color: "#FFFFFF" }}>
                {v.text}
              </Text>
            </View>
          </Pressable>
          <View style={{ flexDirection: "row", paddingHorizontal: 8, paddingBottom: 12 }}>
            <Action icon="doc" label="Read" onPress={readChapter} />
            <Action icon="send" label="Send" onPress={() => router.push({ pathname: "/share-verse", params: { label: v.reference } })} />
            <Action icon="share" label="Share" onPress={share} />
            <Action icon="more" label="More" onPress={hideMenu} />
          </View>
        </View>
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
