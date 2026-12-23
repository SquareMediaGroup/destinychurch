// A whole passage (from a verse card's "Read more", or the verse of the day):
// the words, the version and copyright line, Read in Bible App, and Share to a
// chat, which sends the reference as a message so it arrives as a verse card.
// The verse of the day opens its whole chapter here (whole=1), with headings and
// verse numbers, and the Bible App button then carries on from the next chapter.

import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { passageLabel, type D1PassageBlock } from "@destiny/shared";
import { ListenButton, NoteList, useChapterMarks, VerseBar } from "@/components/ChapterTools";
import { Icon } from "@/components/Icon";
import { MiniPlayer } from "@/components/MiniPlayer";
import { usePane, useScreenParams } from "@/components/Pane";
import { EmptyState, ErrorState, FloatingBack, LargeTitle, Lead, PrimaryButton, TextButton } from "@/components/ui";
import { openInBibleApp, passageUrl, usePassage } from "@/lib/bible";
import { bibleReading, useBibleReading } from "@/state/bible";
import { neighbourChapter, useBibleAudio } from "@/state/bibleAudio";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

/** A link with no passage in it (cut short, or mistyped) says so instead of opening. */
export default function PassageScreen() {
  const t = useTheme();
  const [{ id }] = useScreenParams<{ id?: string }>();
  if (id) return <Passage />;
  return (
    <View style={{ flex: 1, backgroundColor: t.grouped, justifyContent: "center" }}>
      <EmptyState title="Passage not found" body="This link doesn't say which passage to open. Find it in the Bible tab instead." />
      <FloatingBack background={t.grouped} />
    </View>
  );
}

function Passage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [{ id, bible, votd, whole }, setParams] = useScreenParams<{ id: string; bible?: string; votd?: string; whole?: string }>();
  const pane = usePane();
  const chosen = useBibleReading().version;
  // A link to a particular version keeps it until you pick another here.
  const bibleId = chosen || Number(bible) || 0;
  const passage = usePassage(id, bibleId, !!whole);
  const [book, chapter] = id.split(".");
  const previous = whole ? neighbourChapter(`${book}.${chapter}`, -1) : null;
  const next = whole ? neighbourChapter(`${book}.${chapter}`, 1) : null;
  const go = (to: string) => {
    setSelected(null);
    scroller.current?.scrollTo({ y: 0, animated: false });
    setParams({ id: to });
  };
  // Listening, highlights and notes belong to a whole chapter.
  const chapterId = whole ? `${book}.${chapter}` : null;
  const marks = useChapterMarks(chapterId, passage.data?.bibleId);
  const [selected, setSelected] = useState<string | null>(null);
  const marking = marks.connected && !!chapterId && !!passage.data?.blocks;

  useEffect(() => {
    if (chapterId) bibleReading.setLast(chapterId);
  }, [chapterId]);

  // Listening along: keep the verse being read in view, and follow into the next chapter.
  const playing = useBibleAudio();
  const scroller = useRef<ScrollViewInstance>(null);
  const tops = useRef(new Map<string, number>());
  const textTop = useRef(0);
  const spoken = playing && playing.chapterId === chapterId && playing.playing ? playing.verse : null;
  const heard = useRef<string | null>(null);
  useEffect(() => {
    const y = spoken ? tops.current.get(spoken) : undefined;
    if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, textTop.current + y - 160), animated: true });
  }, [spoken]);
  useEffect(() => {
    const now = playing?.chapterId ?? null;
    if (heard.current && heard.current === chapterId && now && now !== chapterId) setParams({ id: now });
    heard.current = now;
  }, [playing?.chapterId, chapterId, setParams]);

  const url = next ? passageUrl(next, bibleId) : passageUrl(id, bibleId, passage.data?.webUrl);

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView ref={scroller} contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <View style={{ gap: 6 }}>
          {votd ? <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>Verse of the day</Text> : null}
          <Pressable accessibilityRole="button" accessibilityHint="Opens the list of books" disabled={!whole || !!pane} onPress={() => router.push("/bible-books")}>
            <LargeTitle>{passage.data?.reference ?? id}</LargeTitle>
          </Pressable>
          {passage.data?.versionTitle ? <Lead>{passage.data.versionTitle}</Lead> : null}
        </View>
        {chapterId && passage.data ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <ListenButton chapterId={chapterId} bibleId={passage.data.bibleId} />
            <Pressable accessibilityRole="button" accessibilityLabel="Change version" onPress={() => router.push("/bible-version")} style={({ pressed }) => ({ justifyContent: "center", minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: pressed ? t.fill2 : t.fill })}>
              <Text style={{ fontSize: 15, fontWeight: "600", color: t.text }}>{passage.data.abbreviation ?? "Version"}</Text>
            </Pressable>
          </View>
        ) : null}
        {passage.isError ? (
          <ErrorState message={errorMessage(passage.error, "Couldn't load this verse.")} onRetry={() => void passage.refetch()} />
        ) : passage.data ? (
          <>
            {passage.data.blocks ? (
              <View onLayout={(e) => void (textTop.current = e.nativeEvent.layout.y)}>
                <Blocks blocks={passage.data.blocks} chapterId={chapterId} marking={marking} colors={marks.colors} selected={selected} spoken={spoken} onPlace={(v, y) => tops.current.set(v, y)} onSelect={(v) => setSelected((s) => (s === v ? null : v))} />
              </View>
            ) : (
              <Text selectable style={{ fontSize: 19, lineHeight: 29, color: t.text }}>{passage.data.text}</Text>
            )}
            {passage.data.copyright ? <Text style={{ fontSize: 12, lineHeight: 17, color: t.muted }}>{passage.data.copyright}</Text> : null}
          </>
        ) : null}
        {marking ? <NoteList notes={marks.notes} onDelete={(n) => void marks.deleteNote(n)} onEdit={marks.editNote} /> : null}
        {marking && marks.error ? <Text style={{ fontSize: 13, color: t.muted }}>{errorMessage(marks.error, "Couldn't load your highlights.")}</Text> : null}
        {chapterId && !marks.connected ? <TextButton label="Connect YouVersion to highlight and take notes" onPress={() => router.push("/youversion")} style={{ alignSelf: "center" }} /> : null}
        {previous || next ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {previous ? <Turn label={passageLabel(previous) ?? previous} back onPress={() => go(previous)} /> : <View />}
            {next ? <Turn label={passageLabel(next) ?? next} onPress={() => go(next)} /> : <View />}
          </View>
        ) : null}
        <PrimaryButton label="Share to a chat" onPress={() => router.push({ pathname: "/share-verse", params: { label: passage.data?.reference ?? id } })} />
        <TextButton label={whole ? "Carry on in the Bible App" : "Read in Bible App"} onPress={() => void openInBibleApp(url)} style={{ alignSelf: "center" }} />
      </ScrollView>
      {(marking && selected) || playing ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 8, gap: 8 }}>
          {marking && selected ? <VerseBar key={selected} passageId={selected} color={marks.colors.get(selected)} onColor={(c) => void marks.highlight(selected, c)} onNote={(text) => marks.addNote(selected, text)} onClose={() => setSelected(null)} /> : null}
          <MiniPlayer />
        </View>
      ) : null}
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
function Blocks({ blocks, chapterId, marking, colors, selected, spoken, onPlace, onSelect }: { blocks: D1PassageBlock[]; chapterId: string | null; marking: boolean; colors: Map<string, string>; selected: string | null; spoken: string | null; onPlace: (verseId: string, y: number) => void; onSelect: (verseId: string) => void }) {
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
          <Text key={i} selectable={!marking} onLayout={(e) => ids[i].forEach((v) => v && onPlace(v, e.nativeEvent.layout.y))} style={{ fontSize: 19, lineHeight: 29, color: t.text, paddingLeft: b.indent * 16 }}>
            {b.verses.map((v, j) => {
              const id = ids[i][j];
              const color = id ? colors.get(id) : undefined;
              return (
                <Text key={j} onPress={id && marking ? () => onSelect(id) : undefined} suppressHighlighting>
                  {j ? " " : ""}
                  {v.number ? <Text style={{ fontSize: 12, fontWeight: "700", color: t.muted }}>{`${v.number}\u00A0`}</Text> : null}
                  <Text style={{ backgroundColor: id && id === spoken ? t.accentSoft : color ? `#${color}55` : undefined, textDecorationLine: id && id === selected ? "underline" : "none" }}>{v.text}</Text>
                </Text>
              );
            })}
          </Text>
        ),
      )}
    </View>
  );
}
