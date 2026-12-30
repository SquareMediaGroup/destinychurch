// A verse card: the passage a message (or a note) mentions, as YouVersion has
// it in the church's Bible. Up to about six verses; a longer passage is cut with
// "Read more", which opens it whole; whether it was cut is measured, since the
// same words take more lines on a small phone, in a bubble or in large text. Always with the version and the
// publisher's copyright line under it (YouVersion requires it), and "Read in
// Bible App". If the words can't be loaded (YouVersion down, or not set up yet)
// it says so and still offers the Bible App; a verse this version doesn't have says that.

import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import type { D1VerseRef } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { isNoSuchPassage, openInBibleApp, passageUrl, usePassage } from "@/lib/bible";
import { useTheme } from "@/theme/tokens";

const LINES = 8;
/** Enough words to overflow LINES at any width we show, so a whole psalm isn't laid out just to count. */
const MEASURED_CHARS = 1200;

export interface VerseTones {
  text: string;
  soft: string;
  panel: string;
  name: string;
}

export function VerseCard({ verse, tones: k, style }: { verse: D1VerseRef; tones?: VerseTones; style?: object }) {
  const t = useTheme();
  const tone = k ?? { text: t.text, soft: t.muted, panel: t.card, name: t.tint };
  const passage = usePassage(verse.passageId, verse.bibleId);
  const url = passageUrl(verse.passageId, verse.bibleId, passage.data?.webUrl);
  const missing = isNoSuchPassage(passage.error);
  const [lineCount, setLineCount] = useState(0);
  const long = lineCount > LINES;
  const open = () => router.push({ pathname: "/passage", params: { id: verse.passageId, bible: String(verse.bibleId) } });

  return (
    <View style={[{ marginTop: 6, borderRadius: 14, backgroundColor: tone.panel, padding: 10, gap: 6, minWidth: 220 }, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="book" size={13} color={tone.name} strokeWidth={2.2} />
        <Text style={{ fontSize: 12, fontWeight: "600", color: tone.name }}>{passage.data?.reference ?? verse.label}</Text>
      </View>
      {passage.isPending ? (
        <Text style={{ fontSize: 14, color: tone.soft }}>Loading the verse</Text>
      ) : passage.isError ? (
        <Text style={{ fontSize: 14, color: tone.soft }}>{missing ? `${verse.label} isn't in this Bible version. Check the chapter and verse.` : "Couldn't load this verse."}</Text>
      ) : (
        <Pressable onPress={open} accessibilityRole="button" accessibilityHint="Opens the whole passage">
          {/* The same words uncut and unseen, to count their lines: a cut Text only reports the lines it shows. */}
          <Text
            onTextLayout={(e) => setLineCount(e.nativeEvent.lines.length)}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ position: "absolute", left: 0, right: 0, top: 0, opacity: 0, fontSize: 15, lineHeight: 21 }}
          >
            {passage.data.text.slice(0, MEASURED_CHARS)}
          </Text>
          <Text numberOfLines={LINES} style={{ fontSize: 15, lineHeight: 21, color: tone.text }}>
            {passage.data.text}
          </Text>
          {long ? <Text style={{ fontSize: 13, fontWeight: "600", color: tone.name, paddingTop: 4 }}>Read more</Text> : null}
        </Pressable>
      )}
      {passage.data ? (
        // One line, so it doesn't outweigh a short verse. YouVersion asks for it near the words; a tap opens all of it.
        <Pressable onPress={() => router.push("/bible-copyright")} accessibilityRole="button" accessibilityHint="Opens the full copyright notice" hitSlop={6}>
          <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, color: tone.soft }}>
            {[passage.data.abbreviation, passage.data.copyright?.replace(/\s+/g, " ")].filter(Boolean).join(" · ")}
          </Text>
        </Pressable>
      ) : null}
      <Pressable onPress={() => void openInBibleApp(url)} accessibilityRole="link" hitSlop={6}>
        <Text style={{ fontSize: 13, fontWeight: "600", color: tone.name }}>Read in Bible App</Text>
      </Pressable>
    </View>
  );
}
