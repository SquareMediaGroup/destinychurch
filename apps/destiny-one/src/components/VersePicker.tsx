// Choosing a passage by tapping, like the Bible app: every book in order, a
// book opens to its chapters, a chapter to its verses. One tap picks a verse; a
// second, later one makes it a range. Used by the Verse screen (app/verse.tsx).

import { useRef } from "react";
import { ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { NEW_TESTAMENT_BOOKS, OLD_TESTAMENT_BOOKS, searchBooks, verseCount, type BibleBook } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { animateLayout, PressableScale } from "@/components/Motion";
import { Card, SectionLabel, Separator, TextButton } from "@/components/ui";
import { useTheme } from "@/theme/tokens";

export interface Picked {
  book: BibleBook;
  chapter: number;
  /** The whole chapter, chosen as such. With this false and no `start`, nothing is chosen yet. */
  whole: boolean;
  start: number | null;
  end: number | null;
}

/** The books, filtered by `query`. Tapping one shows its chapters under it. */
export function BookList({ query, open, onOpen, onChapter }: { query: string; open: string | null; onOpen: (bookId: string | null) => void; onChapter: (book: BibleBook, chapter: number) => void }) {
  const t = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  // Where each section and row sits, so a book opened near the bottom is brought into view.
  const tops = useRef<Record<string, number>>({});
  const found = new Set(searchBooks(query).map((b) => b.id));
  const sections = [
    { title: "Old Testament", books: OLD_TESTAMENT_BOOKS },
    { title: "New Testament", books: NEW_TESTAMENT_BOOKS },
  ]
    .map((s) => ({ ...s, books: s.books.filter((b) => found.has(b.id)) }))
    .filter((s) => s.books.length > 0);
  // One book left: no need to tap it too.
  const only = query.trim() && found.size === 1 ? [...found][0] : null;

  function toggle(section: string, book: BibleBook) {
    const opening = open !== book.id;
    animateLayout();
    onOpen(opening ? book.id : null);
    // Once the chapters (and any closing above) have been laid out.
    if (opening) setTimeout(() => scroll.current?.scrollTo({ y: Math.max((tops.current[section] ?? 0) + (tops.current[book.id] ?? 0) - 8, 0), animated: true }), 60);
  }

  return (
    <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ gap: 18, paddingVertical: 14 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      {sections.map((s) => (
        <View key={s.title} style={{ gap: 8 }} onLayout={(e) => void (tops.current[s.title] = e.nativeEvent.layout.y)}>
          <SectionLabel>{s.title}</SectionLabel>
          <Card>
            {s.books.map((b, i) => {
              const expanded = open === b.id || only === b.id;
              return (
                <View key={b.id} onLayout={(e) => void (tops.current[b.id] = e.nativeEvent.layout.y)}>
                  {i > 0 ? <Separator /> : null}
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    accessibilityLabel={b.name}
                    onPress={() => toggle(s.title, b)}
                    scaleTo={0.98}
                    style={{ minHeight: 50, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
                  >
                    <Text style={{ flex: 1, fontSize: 17, fontWeight: expanded ? "600" : "400", color: expanded ? t.tint : t.text }}>{b.name}</Text>
                    <View style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}>
                      <Icon name="chevronDown" size={18} color={t.muted} />
                    </View>
                  </PressableScale>
                  {expanded ? (
                    <View style={{ paddingHorizontal: 12, paddingBottom: 14 }}>
                      <NumberGrid count={b.chapters} label={(n) => `${b.name} chapter ${n}`} onPress={(n) => onChapter(b, n)} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
        </View>
      ))}
      {sections.length === 0 ? <Text style={{ paddingHorizontal: 4, fontSize: 15, color: t.muted }}>No book matches. Try a name like Romans, or a reference like John 3:16.</Text> : null}
    </ScrollView>
  );
}

/** The verses of one chapter. */
export function VerseGrid({ picked, onPick, onBack }: { picked: Picked; onPick: (next: Picked) => void; onBack: () => void }) {
  const t = useTheme();
  const { book, chapter, whole, start, end } = picked;

  function tap(n: number) {
    // A later verse after one is picked makes a range; anything else starts again.
    if (start !== null && end === null && n > start) onPick({ ...picked, end: n });
    else onPick({ ...picked, whole: false, start: n, end: null });
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }}>
        <Text accessibilityRole="header" style={{ flexShrink: 1, fontSize: 22, fontWeight: "700", color: t.text }}>
          {book.name} {chapter}
        </Text>
        <TextButton label="All books" onPress={onBack} />
      </View>
      <Text style={{ paddingHorizontal: 4, fontSize: 14, color: t.muted }}>Tap a verse. Tap a later one too for a range.</Text>
      <Card style={{ padding: 12, gap: 10 }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityState={{ selected: whole }}
          feedback="selection"
          onPress={() => onPick({ ...picked, whole: true, start: null, end: null })}
          style={{ minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: whole ? t.accent : t.fill }}
        >
          <Text style={{ fontSize: 16, fontWeight: "600", color: whole ? t.onAccent : t.text }}>Whole chapter</Text>
        </PressableScale>
        <NumberGrid
          count={verseCount(book.id, chapter)}
          label={(n) => `Verse ${n}`}
          on={(n) => start !== null && n >= start && n <= (end ?? start)}
          onPress={tap}
        />
      </Card>
    </View>
  );
}

const COLUMNS = 6;

function NumberGrid({ count, label, on, onPress }: { count: number; label: (n: number) => string; on?: (n: number) => boolean; onPress: (n: number) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
        const selected = on?.(n) ?? false;
        return (
          <PressableScale
            key={n}
            accessibilityRole="button"
            accessibilityLabel={label(n)}
            accessibilityState={{ selected }}
            feedback="selection"
            onPress={() => onPress(n)}
            wrapStyle={{ width: `${100 / COLUMNS}%`, padding: 3 }}
            style={{ height: 46, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: selected ? t.accent : t.fill }}
          >
            <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 17, fontWeight: selected ? "700" : "500", color: selected ? t.onAccent : t.text }}>
              {n}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}
