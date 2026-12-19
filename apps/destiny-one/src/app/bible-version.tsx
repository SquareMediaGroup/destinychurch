// Which Bible you read in: the church's, or another English one.

import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { D1BibleVersion } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { ErrorState, FloatingBack, LargeTitle, SectionLabel } from "@/components/ui";
import { api } from "@/lib/api";
import { bibleReading, useBibleReading } from "@/state/bible";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function BibleVersion() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { version, versions: used } = useBibleReading();
  const versions = useQuery({ queryKey: ["bibleVersions"], queryFn: () => api.bibleVersions(), staleTime: 86_400_000, retry: 1 });
  const pick = (id: number) => {
    bibleReading.setVersion(id);
    router.back();
  };
  const all = versions.data ?? [];
  const mine = used.flatMap((id) => all.find((v) => v.id === id) ?? []);
  const rest = all.filter((v) => !used.includes(v.id));
  const row = (v: D1BibleVersion) => <Row key={v.id} code={v.abbreviation} title={v.title} on={version === v.id} onPress={() => pick(v.id)} />;

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 12 }}>
        <LargeTitle>Version</LargeTitle>
        <Row code="DC" title="Our church's choice" on={version === 0} onPress={() => pick(0)} />
        {mine.length ? <SectionLabel>Your versions</SectionLabel> : null}
        {mine.map(row)}
        {rest.length ? <SectionLabel>{mine.length ? "More versions" : "All versions"}</SectionLabel> : null}
        {rest.map(row)}
        {versions.isPending ? <ActivityIndicator color={t.text} /> : null}
        {versions.isError ? <ErrorState message={errorMessage(versions.error, "Couldn't load the versions.")} onRetry={() => void versions.refetch()} /> : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}

/** A version as its short code on a tile, with the full name beside it. */
function Row({ code, title, on, onPress }: { code: string; title: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={title} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 10, borderRadius: 18, backgroundColor: on || pressed ? t.fill : "transparent" })}>
      <View style={{ width: 66, height: 66, borderRadius: 12, alignItems: "center", justifyContent: "center", padding: 4, backgroundColor: on ? t.grouped : t.fill }}>
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontFamily: Platform.OS === "ios" ? "ui-serif" : "serif", fontSize: 16, fontWeight: "700", color: t.text }}>{code}</Text>
      </View>
      <Text style={{ flex: 1, fontSize: 17, lineHeight: 23, color: t.text }}>{title}</Text>
      {on ? <Icon name="check" size={17} color={t.tint} strokeWidth={3} /> : null}
    </Pressable>
  );
}
