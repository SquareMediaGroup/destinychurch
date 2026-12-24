// Choose a passage and drop it in: tap a book, chapter and verse, or type a
// reference ("John 3:16", "Rom 8:28-30", "Psalm 23"). From a chat (?groupId=) it
// is sent as a message, which gets a verse card; from a sermon note (?note=) it
// is added to the note, under the line you were on (?after=).

import { useState } from "react";
import { ScrollView } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { findReference, pickedReference } from "@destiny/shared";
import { VerseCard } from "@/components/VerseCard";
import { BookList, VerseGrid, type Picked } from "@/components/VersePicker";
import { PageSheetButtons } from "@/components/Sheet";
import { Field, ModalForm, ModalHeader, PrimaryButton } from "@/components/ui";
import { appendToNote } from "@/state/notes";
import { useSettled } from "@/lib/useSettled";
import { verseDraft } from "@/state/verseDraft";
import { useTheme } from "@/theme/tokens";

export default function VerseScreen() {
  const t = useTheme();
  const { groupId, note, after } = useLocalSearchParams<{ groupId?: string; note?: string; after?: string }>();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);

  const text = !picked ? query : picked.whole || picked.start !== null ? pickedReference(picked.book, picked.chapter, picked.start, picked.end) : "";
  const ref = parse(text);
  // The preview waits for typing (or tapping out a range) to stop; the button follows at once.
  const preview = parse(useSettled(text));

  function add() {
    if (!ref) return;
    // A picked passage goes as written out, so it's read back as the same one.
    const words = picked ? text : ref.label;
    if (groupId) verseDraft.set(`chat:${groupId}`, words);
    else if (note) void appendToNote(note, words, after ? Number(after) : undefined);
    router.back();
  }

  const card =
    ref && preview ? (
      // The bibleId is the church's default: the server answers in its version when none is given.
      <VerseCard key={preview.passageId} verse={{ passageId: preview.passageId, bibleId: 0, label: preview.label }} />
    ) : null;

  return (
    <ModalForm>
      <ModalHeader title="Verse" />
      {picked ? (
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 14 }}>
            <VerseGrid picked={picked} onPick={setPicked} onBack={() => setPicked(null)} />
          </ScrollView>
          {/* Below the numbers, so they don't move between the first tap and the second. */}
          {card ? <ScrollView style={{ flexGrow: 0, maxHeight: 280 }}>{card}</ScrollView> : null}
        </>
      ) : (
        <>
          <Field
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="Find a book or type a reference"
            placeholder="Find a book, or type John 3:16"
            background={t.card}
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="done"
            onSubmitEditing={add}
            containerStyle={{ marginTop: 6 }}
          />
          {ref ? (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 14 }} keyboardShouldPersistTaps="handled">
              {card}
            </ScrollView>
          ) : (
            <BookList query={query} open={open} onOpen={setOpen} onChapter={(book, chapter) => setPicked({ book, chapter, whole: false, start: null, end: null })} />
          )}
        </>
      )}
      {ref ? (
        <PageSheetButtons>
          <PrimaryButton label={`${groupId ? "Send" : "Add"} ${ref.label}`} onPress={add} />
        </PageSheetButtons>
      ) : null}
    </ModalForm>
  );
}

function parse(query: string) {
  return findReference(query.trim()) ?? findReference(capitalise(query.trim()));
}

/** "john 3:16" works as typed; "romans 8" needs a capital, which the finder asks for in messages but not here. */
function capitalise(s: string): string {
  return s.replace(/(^|\s)(\p{Ll})/u, (_m, sp: string, c: string) => sp + c.toUpperCase());
}
