// The chapters of one book.

import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BIBLE_BOOKS } from "@destiny/shared";
import { FloatingBack, LargeTitle } from "@/components/ui";
import { useBibleReading } from "@/state/bible";
import { useTheme } from "@/theme/tokens";

export default function BibleBook() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { version } = useBibleReading();
  const { book: id } = useLocalSearchParams<{ book: string }>();
  const book = BIBLE_BOOKS.find((b) => b.id === id) ?? BIBLE_BOOKS[0];

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <LargeTitle>{book.name}</LargeTitle>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {Array.from({ length: book.chapters }, (_, n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${book.name} ${n + 1}`} onPress={() => router.push({ pathname: "/passage", params: { id: `${book.id}.${n + 1}`, bible: String(version), whole: "1" } })} style={({ pressed }) => ({ width: 58, height: 58, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? t.fill2 : t.fill })}>
              <Text style={{ fontSize: 18, fontWeight: "600", color: t.text }}>{n + 1}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
