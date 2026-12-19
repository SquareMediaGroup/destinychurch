// Find a verse by what it's about, with YouVersion's suggestions and themes
// while you type.

import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { findReference } from "@destiny/shared";
import { Card, Field, FloatingBack, LargeTitle, Lead, SectionLabel } from "@/components/ui";
import { api } from "@/lib/api";
import { useBibleReading } from "@/state/bible";
import { useTheme } from "@/theme/tokens";

export default function BibleSearch() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { version } = useBibleReading();
  const params = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState(params.q ?? "");
  const [settled, setSettled] = useState(params.q ?? "");
  const q = text.trim();
  useEffect(() => {
    const id = setTimeout(() => setSettled(q), 450);
    return () => clearTimeout(id);
  }, [q]);
  const suggest = useQuery({ queryKey: ["bibleSuggest", settled], queryFn: () => api.bibleSuggest(settled), enabled: settled.length >= 2, staleTime: 3_600_000, retry: false });
  const verses = useQuery({ queryKey: ["bibleSearch", settled], queryFn: () => api.bibleSearch(settled), enabled: settled.length >= 3, staleTime: 3_600_000, retry: false });
  // "John 3" typed in full goes straight there.
  const reference = findReference(q);
  const open = (passageId: string, bibleId: number) => router.push({ pathname: "/passage", params: { id: passageId.split(".").slice(0, 2).join("."), bible: String(bibleId), whole: "1" } });
  const chips = settled.length >= 2 ? [...(suggest.data?.topics.flatMap((topic) => [topic.name, ...topic.related]) ?? []), ...(suggest.data?.queries ?? [])] : ["peace", "hope", "anxiety", "forgiveness", "strength", "love"];

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 14 }}>
        <LargeTitle>Search the Bible</LargeTitle>
        <Field value={text} onChangeText={setText} placeholder="A word, a theme or a reference" autoFocus={!params.q} autoCorrect={false} returnKeyType="search" />
        {reference ? (
          <Card style={{ padding: 14 }}>
            <Text onPress={() => open(reference.passageId, version)} style={{ fontSize: 16, fontWeight: "600", color: t.tint }}>{`Read ${reference.label}`}</Text>
          </Card>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {[...new Set(chips)].slice(0, 12).map((chip) => (
            <Pressable key={chip} accessibilityRole="button" onPress={() => setText(chip)} style={({ pressed }) => ({ minHeight: 32, borderRadius: 16, paddingHorizontal: 12, justifyContent: "center", backgroundColor: pressed ? t.fill2 : t.fill })}>
              <Text style={{ fontSize: 14, color: t.text }}>{chip}</Text>
            </Pressable>
          ))}
        </View>
        {verses.isFetching ? <ActivityIndicator color={t.text} /> : null}
        {settled.length >= 3 && verses.data?.length ? <SectionLabel>Verses</SectionLabel> : null}
        {settled.length >= 3
          ? verses.data?.map((v) => (
              <Pressable key={v.passageId} accessibilityRole="button" onPress={() => open(v.passageId, v.bibleId)}>
                <Card style={{ padding: 14, gap: 4 }}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: t.text }}>{v.reference}</Text>
                  <Text numberOfLines={4} style={{ fontSize: 15, lineHeight: 21, color: t.muted }}>{v.text}</Text>
                </Card>
              </Pressable>
            ))
          : null}
        {settled.length >= 3 && !verses.isFetching && !verses.data?.length ? <Lead>No verses found.</Lead> : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
