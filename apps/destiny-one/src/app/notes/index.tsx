// Sermon notes (Church tab, under Watch and listen), after Apple Notes: newest
// first under Today, Yesterday and so on, searchable, swipe one left to delete
// it, and a round button to start one. Kept on this phone.

import { useMemo, useState } from "react";
import { Alert, Image, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Paths } from "expo-file-system";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { SwipeActions } from "@/components/Swipe";
import { Card, EmptyState, Field, FloatingBack, LargeTitle, SectionLabel, Separator } from "@/components/ui";
import { listTime, plural } from "@/lib/format";
import { photosIn } from "@/lib/noteHtml";
import { groupNotes } from "@/lib/noteGroups";
import { createNote, deleteNote, useNotes, type SermonNote } from "@/state/notes";
import { useTheme } from "@/theme/tokens";

export default function Notes() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const notes = useNotes();
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupNotes((notes ?? []).filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)));
  }, [notes, query]);

  async function start() {
    const note = await createNote(null, undefined, "");
    router.push(`/notes/${note.id}`);
  }

  function remove(note: SermonNote) {
    Alert.alert("Delete this note?", "It can't be brought back.", [
      { text: "Keep it", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void deleteNote(note.id) },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 110, gap: 16 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={{ paddingHorizontal: 4 }}>
          <LargeTitle>Notes</LargeTitle>
          {notes?.length ? <Text style={{ fontSize: 15, color: t.muted }}>{plural(notes.length, "note")}</Text> : null}
        </View>
        {notes?.length ? <Field value={query} onChangeText={setQuery} placeholder="Search your notes" background={t.card} leading={<Icon name="search" size={16} color={t.subtle} />} /> : null}
        {notes && groups.length === 0 ? (
          <EmptyState title={notes.length ? "No notes match" : "No notes yet"} body={notes.length ? "Try another word." : "Start one during a sermon. Type a reference like John 3:16 and the verse shows under your note."} />
        ) : null}
        {groups.map((group) => (
          <View key={group.label} style={{ gap: 6 }}>
            <SectionLabel>{group.label}</SectionLabel>
            <Card>
              {group.notes.map((n, i) => (
                <View key={n.id}>
                  {i > 0 ? <Separator /> : null}
                  <SwipeActions background={t.card} actions={[{ key: "delete", label: "Delete", icon: "trash", bg: "#C9281E", onPress: () => remove(n) }]}>
                    <NoteRow note={n} />
                  </SwipeActions>
                </View>
              ))}
            </Card>
          </View>
        ))}
        {notes?.length ? (
          <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted, textAlign: "center", paddingHorizontal: 20 }}>
            {Platform.OS === "ios" ? "Kept on this phone, and in its iCloud backup if you have that on. Signing out removes them." : "Kept on this phone. Signing out removes them."}
          </Text>
        ) : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
      <View style={{ position: "absolute", right: insets.right + 20, bottom: insets.bottom + 16 }}>
        <PressableScale accessibilityRole="button" accessibilityLabel="New note" feedback="tick" onPress={() => void start()} scaleTo={0.9}>
          <View style={[{ width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", backgroundColor: t.accent }, t.shadow]}>
            <Icon name="compose" size={26} color={t.onAccent} strokeWidth={2} />
          </View>
        </PressableScale>
      </View>
    </View>
  );
}

function NoteRow({ note }: { note: SermonNote }) {
  const t = useTheme();
  const photo = photosIn(note.html ?? "")[0];
  const line = note.body.split("\n").find((l) => l.trim())?.replace(/^(#+|-|\[[ x]\])\s+/, "");
  return (
    <Pressable onPress={() => router.push(`/notes/${note.id}`)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, backgroundColor: pressed ? t.fill : "transparent" })}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{note.title || "New note"}</Text>
        <Text numberOfLines={1} style={{ fontSize: 15, color: t.muted }}>
          <Text style={{ color: t.text }}>{listTime(note.updatedAt)}</Text>
          {`  ${line ?? (photo ? "Photo" : "No more text")}`}
        </Text>
      </View>
      {photo ? <Image source={{ uri: `${Paths.document.uri.replace(/\/?$/, "/")}${photo}` }} accessibilityIgnoresInvertColors style={{ width: 44, height: 44, borderRadius: 8 }} /> : null}
    </Pressable>
  );
}
