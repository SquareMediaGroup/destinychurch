// A whole passage (from a verse card's "Read more", or the verse of the day):
// the words, the version and copyright line, Read in Bible App, and Share to a
// chat, which sends the reference as a message so it arrives as a verse card.
// The verse of the day opens its whole chapter here (whole=1), with headings and
// verse numbers, and the Bible App button then carries on from the next chapter.

import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BIBLE_BOOKS, type D1PassageBlock } from "@destiny/shared";
import { ListenButton, NoteList, useChapterMarks, VerseBar } from "@/components/ChapterTools";
import { ErrorState, FloatingBack, LargeTitle, Lead, PrimaryButton, TextButton } from "@/components/ui";
import { openInBibleApp, passageUrl, usePassage } from "@/lib/bible";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function Passage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id, bible, votd, whole } = useLocalSearchParams<{ id: string; bible?: string; votd?: string; whole?: string }>();
  const bibleId = Number(bible) || 0;
  const passage = usePassage(id, bibleId, !!whole);
  // After a whole chapter, the next one (the same one again at the end of a book).
  const [book, chapter] = id.split(".");
  const next = whole && Number(chapter) < (BIBLE_BOOKS.find((b) => b.id === book)?.chapters ?? 0) ? `${book}.${Number(chapter) + 1}` : null;
  // Listening, highlights and notes belong to a whole chapter.
  const chapterId = whole ? `${book}.${chapter}` : null;
  const marks = useChapterMarks(chapterId, passage.data?.bibleId);
  const [selected, setSelected] = useState<string | null>(null);
  const marking = marks.connected && !!chapterId && !!passage.data?.blocks;
  const url = next ? passageUrl(next, bibleId) : passageUrl(id, bibleId, passage.data?.webUrl);

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <View style={{ gap: 6 }}>
          {votd ? <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>Verse of the day</Text> : null}
          <LargeTitle>{passage.data?.reference ?? id}</LargeTitle>
          {passage.data?.versionTitle ? <Lead>{passage.data.versionTitle}</Lead> : null}
        </View>
        {chapterId && passage.data ? <ListenButton chapterId={chapterId} bibleId={passage.data.bibleId} /> : null}
        {passage.isError ? (
          <ErrorState message={errorMessage(passage.error, "Couldn't load this verse.")} onRetry={() => void passage.refetch()} />
        ) : passage.data ? (
          <>
            {passage.data.blocks ? (
              <Blocks blocks={passage.data.blocks} chapterId={marking ? chapterId : null} colors={marks.colors} selected={selected} onSelect={(v) => setSelected((s) => (s === v ? null : v))} />
            ) : (
              <Text selectable style={{ fontSize: 19, lineHeight: 29, color: t.text }}>{passage.data.text}</Text>
            )}
            {passage.data.copyright ? <Text style={{ fontSize: 12, lineHeight: 17, color: t.muted }}>{passage.data.copyright}</Text> : null}
          </>
        ) : null}
        {marking ? <NoteList notes={marks.notes} onDelete={(n) => void marks.deleteNote(n)} /> : null}
        {marking && marks.error ? <Text style={{ fontSize: 13, color: t.muted }}>{errorMessage(marks.error, "Couldn't load your highlights.")}</Text> : null}
        {chapterId && !marks.connected ? <TextButton label="Connect YouVersion to highlight and take notes" onPress={() => router.push("/youversion")} style={{ alignSelf: "center" }} /> : null}
        <PrimaryButton label="Share to a chat" onPress={() => router.push({ pathname: "/share-verse", params: { label: passage.data?.reference ?? id } })} />
        <TextButton label={whole ? "Carry on in the Bible App" : "Read in Bible App"} onPress={() => void openInBibleApp(url)} style={{ alignSelf: "center" }} />
      </ScrollView>
      {marking && selected ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 8 }}>
          <VerseBar key={selected} passageId={selected} color={marks.colors.get(selected)} onColor={(c) => void marks.highlight(selected, c)} onNote={(text) => marks.addNote(selected, text)} onClose={() => setSelected(null)} />
        </View>
      ) : null}
      <FloatingBack background={t.grouped} />
    </View>
  );
}

/** A chapter as printed: section headings, paragraphs and poetry, with verse numbers. */
function Blocks({ blocks, chapterId, colors, selected, onSelect }: { blocks: D1PassageBlock[]; chapterId: string | null; colors: Map<string, string>; selected: string | null; onSelect: (verseId: string) => void }) {
  const t = useTheme();
  // A verse can run over several lines, and only the first carries its number.
  const ids: (string | null)[][] = [];
  blocks.reduce((last, b) => {
    if (b.type === "heading") {
      ids.push([]);
      return last;
    }
    ids.push(
      b.verses.map((v) => {
        if (v.number) last = parseInt(v.number, 10);
        return chapterId && last ? `${chapterId}.${last}` : null;
      }),
    );
    return last;
  }, 0);
  return (
    <View style={{ gap: 10 }}>
      {blocks.map((b, i) =>
        b.type === "heading" ? (
          <Text key={i} accessibilityRole="header" style={{ fontSize: 17, fontWeight: "700", color: t.text, marginTop: i ? 10 : 0 }}>
            {b.text}
          </Text>
        ) : (
          <Text key={i} selectable={!chapterId} style={{ fontSize: 19, lineHeight: 29, color: t.text, paddingLeft: b.indent * 16 }}>
            {b.verses.map((v, j) => {
              const id = ids[i][j];
              const color = id ? colors.get(id) : undefined;
              return (
                <Text key={j} onPress={id ? () => onSelect(id) : undefined} suppressHighlighting>
                  {j ? " " : ""}
                  {v.number ? <Text style={{ fontSize: 12, fontWeight: "700", color: t.muted }}>{`${v.number}\u00A0`}</Text> : null}
                  <Text style={{ backgroundColor: color ? `#${color}55` : undefined, textDecorationLine: id && id === selected ? "underline" : "none" }}>{v.text}</Text>
                </Text>
              );
            })}
          </Text>
        ),
      )}
    </View>
  );
}
