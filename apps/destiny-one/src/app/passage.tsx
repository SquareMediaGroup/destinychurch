// A whole passage (from a verse card's "Read more", or the verse of the day):
// the words, the version and copyright line, Read in Bible App, and Share to a
// chat, which sends the reference as a message so it arrives as a verse card.
// The verse of the day's Read opens its whole chapter here (whole=1), and the
// Bible App button then carries on from the next chapter.

import { ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BIBLE_BOOKS } from "@destiny/shared";
import { ErrorState, FloatingBack, LargeTitle, Lead, PrimaryButton, TextButton } from "@/components/ui";
import { openInBibleApp, passageUrl, usePassage } from "@/lib/bible";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function Passage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id, bible, votd, whole } = useLocalSearchParams<{ id: string; bible?: string; votd?: string; whole?: string }>();
  const bibleId = Number(bible) || 0;
  const passage = usePassage(id, bibleId);
  // After a whole chapter, the next one (the same one again at the end of a book).
  const [book, chapter] = id.split(".");
  const next = whole && Number(chapter) < (BIBLE_BOOKS.find((b) => b.id === book)?.chapters ?? 0) ? `${book}.${Number(chapter) + 1}` : null;
  const url = next ? passageUrl(next, bibleId) : passageUrl(id, bibleId, passage.data?.webUrl);

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <View style={{ gap: 6 }}>
          {votd ? <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>Verse of the day</Text> : null}
          <LargeTitle>{passage.data?.reference ?? id}</LargeTitle>
          {passage.data?.versionTitle ? <Lead>{passage.data.versionTitle}</Lead> : null}
        </View>
        {passage.isError ? (
          <ErrorState message={errorMessage(passage.error, "Couldn't load this verse.")} onRetry={() => void passage.refetch()} />
        ) : passage.data ? (
          <>
            <Text selectable style={{ fontSize: 19, lineHeight: 29, color: t.text }}>{passage.data.text}</Text>
            {passage.data.copyright ? <Text style={{ fontSize: 12, lineHeight: 17, color: t.muted }}>{passage.data.copyright}</Text> : null}
          </>
        ) : null}
        <PrimaryButton label="Share to a chat" onPress={() => router.push({ pathname: "/share-verse", params: { label: passage.data?.reference ?? id } })} />
        <TextButton label={whole ? "Carry on in the Bible App" : "Read in Bible App"} onPress={() => void openInBibleApp(url)} style={{ alignSelf: "center" }} />
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
