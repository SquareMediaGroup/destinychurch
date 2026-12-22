// Every book in one list. A tap opens its chapters underneath; the chapters you
// opened lately stay pinned at the bottom.

import { useContext, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BIBLE_BOOKS, passageLabel } from "@destiny/shared";
import { OpenPassage } from "@/components/Pane";
import { FloatingBack, LargeTitle, SectionLabel } from "@/components/ui";
import { useBibleReading } from "@/state/bible";
import { useTheme } from "@/theme/tokens";

const FIRST_NEW_TESTAMENT = BIBLE_BOOKS.findIndex((b) => b.id === "MAT");

export default function BibleBooks() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { version, last, recent } = useBibleReading();
  const reading = last?.split(".")[0] ?? null;
  const [open, setOpen] = useState<string | null>(reading);
  const scroller = useRef<ScrollViewInstance>(null);
  const placed = useRef(false);
  const beside = useContext(OpenPassage);
  const read = (chapterId: string) => {
    const params = { id: chapterId, bible: String(version), whole: "1" };
    if (beside) beside(params);
    else router.push({ pathname: "/passage", params });
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView ref={scroller} contentContainerStyle={{ paddingTop: insets.top + 56, paddingBottom: recent.length ? 24 : insets.bottom + 40 }}>
        <LargeTitle style={{ paddingHorizontal: 20, paddingBottom: 8 }}>Books</LargeTitle>
        {BIBLE_BOOKS.map((book, i) => (
          <View
            key={book.id}
            // Start at the book you're reading.
            onLayout={
              book.id === reading
                ? (e) => {
                    if (placed.current) return;
                    placed.current = true;
                    scroller.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - insets.top - 120), animated: false });
                  }
                : undefined
            }
          >
            {i === 0 || i === FIRST_NEW_TESTAMENT ? (
              <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6 }}>
                <SectionLabel>{i ? "New Testament" : "Old Testament"}</SectionLabel>
              </View>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === book.id }} onPress={() => setOpen(open === book.id ? null : book.id)} style={({ pressed }) => ({ minHeight: 56, justifyContent: "center", paddingHorizontal: 20, backgroundColor: pressed || open === book.id ? t.fill : "transparent" })}>
              <Text style={{ fontSize: 19, color: t.text }}>{book.name}</Text>
            </Pressable>
            {open === book.id ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 20, paddingVertical: 14 }}>
                {Array.from({ length: book.chapters }, (_, n) => (
                  <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${book.name} ${n + 1}`} onPress={() => read(`${book.id}.${n + 1}`)} style={({ pressed }) => ({ width: 56, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? t.fill2 : t.fill })}>
                    <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{n + 1}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>
      {recent.length ? (
        <View style={{ borderTopWidth: 1, borderTopColor: t.fill2, paddingTop: 12, paddingBottom: insets.bottom + 10, gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: t.text, paddingHorizontal: 20 }}>Recents</Text>
          <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
            {recent.map((c) => (
              <Pressable key={c} accessibilityRole="button" onPress={() => read(c)} style={({ pressed }) => ({ minWidth: 140, minHeight: 52, justifyContent: "center", borderRadius: 14, paddingHorizontal: 16, backgroundColor: pressed ? t.fill2 : t.fill })}>
                <Text style={{ fontSize: 17, color: t.text }}>{passageLabel(c)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <FloatingBack background={t.grouped} />
    </View>
  );
}
