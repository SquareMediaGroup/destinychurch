// A whole passage (from a verse card's "Read more", or the verse of the day):
// the words, the version and copyright line, Read in Bible App, and Share to a
// chat, which sends the reference as a message so it arrives as a verse card.
// The verse of the day opens its whole chapter here (whole=1), with headings and
// verse numbers, and the Bible App button then carries on from the next chapter.

import { useRef } from "react";
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { passageLabel, type D1PassageBlock } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { EmptyState, ErrorState, FloatingBack, LargeTitle, Lead, PrimaryButton, TextButton } from "@/components/ui";
import { neighbourChapter, openInBibleApp, passageUrl, usePassage } from "@/lib/bible";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

/** A link with no passage in it (cut short, or mistyped) says so instead of opening. */
export default function PassageScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (id) return <Passage />;
  return (
    <View style={{ flex: 1, backgroundColor: t.grouped, justifyContent: "center" }}>
      <EmptyState title="Passage not found" body="This link doesn't say which passage to open." />
      <FloatingBack background={t.grouped} />
    </View>
  );
}

function Passage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id, bible, votd, whole } = useLocalSearchParams<{ id: string; bible?: string; votd?: string; whole?: string }>();
  const scroller = useRef<ScrollViewInstance>(null);
  const bibleId = Number(bible) || 0;
  const passage = usePassage(id, bibleId, !!whole);
  const [book, chapter] = id.split(".");
  const previous = whole ? neighbourChapter(`${book}.${chapter}`, -1) : null;
  const next = whole ? neighbourChapter(`${book}.${chapter}`, 1) : null;
  const go = (to: string) => {
    scroller.current?.scrollTo({ y: 0, animated: false });
    router.setParams({ id: to });
  };
  const url = next ? passageUrl(next, bibleId) : passageUrl(id, bibleId, passage.data?.webUrl);

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView ref={scroller} contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <View style={{ gap: 6 }}>
          {votd ? <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>Verse of the day</Text> : null}
          <LargeTitle>{passage.data?.reference ?? passageLabel(id) ?? id}</LargeTitle>
          {passage.data?.versionTitle ? <Lead>{passage.data.versionTitle}</Lead> : null}
        </View>
        {passage.isError ? (
          <ErrorState message={errorMessage(passage.error, "Couldn't load this verse.")} onRetry={() => void passage.refetch()} />
        ) : passage.data ? (
          <>
            {passage.data.blocks ? <Blocks blocks={passage.data.blocks} /> : <Text selectable style={{ fontSize: 19, lineHeight: 29, color: t.text }}>{passage.data.text}</Text>}
            {passage.data.copyright ? <Text style={{ fontSize: 12, lineHeight: 17, color: t.muted }}>{passage.data.copyright}</Text> : null}
          </>
        ) : null}
        {previous || next ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {previous ? <Turn label={passageLabel(previous) ?? previous} back onPress={() => go(previous)} /> : <View />}
            {next ? <Turn label={passageLabel(next) ?? next} onPress={() => go(next)} /> : <View />}
          </View>
        ) : null}
        <PrimaryButton label="Share to a chat" onPress={() => router.push({ pathname: "/share-verse", params: { label: passage.data?.reference ?? id } })} />
        <TextButton label={whole ? "Carry on in the Bible App" : "Read in Bible App"} onPress={() => void openInBibleApp(url)} style={{ alignSelf: "center" }} />
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}

function Turn({ label, back, onPress }: { label: string; back?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${back ? "Previous" : "Next"} chapter, ${label}`} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, opacity: pressed ? 0.5 : 1 })}>
      {back ? <Icon name="back" size={14} color={t.tint} strokeWidth={2.4} /> : null}
      <Text style={{ fontSize: 15, fontWeight: "600", color: t.tint }}>{label}</Text>
      {back ? null : <Icon name="chevronRight" size={14} color={t.tint} strokeWidth={2.4} />}
    </Pressable>
  );
}

/** A chapter as printed: section headings, paragraphs and poetry, with verse numbers. */
function Blocks({ blocks }: { blocks: D1PassageBlock[] }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {blocks.map((b, i) =>
        b.type === "heading" ? (
          <Text key={i} accessibilityRole="header" style={{ fontSize: 17, fontWeight: "700", color: t.text, marginTop: i ? 10 : 0 }}>
            {b.text}
          </Text>
        ) : (
          <Text key={i} selectable style={{ fontSize: 19, lineHeight: 29, color: t.text, paddingLeft: b.indent * 16 }}>
            {b.verses.map((v, j) => (
              <Text key={j}>
                {j ? " " : ""}
                {v.number ? <Text style={{ fontSize: 12, fontWeight: "700", color: t.muted }}>{`${v.number}\u00A0`}</Text> : null}
                {v.text}
              </Text>
            ))}
          </Text>
        ),
      )}
    </View>
  );
}
