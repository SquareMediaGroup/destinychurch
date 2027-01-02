// Sermon notes (Church tab, under Watch and listen), after Apple Notes: pinned
// ones, then newest first under Today, Yesterday and so on. Folders are chips
// along the top. Swipe one left to pin, move or delete it; deleted ones wait 30
// days in Recently deleted. Kept on this phone.

import { useMemo, useState } from "react";
import { Alert, Platform, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chips } from "@/components/ChurchParts";
import { GlassSurface, liquidGlass } from "@/components/GlassSurface";
import { Icon } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { NoteRow } from "@/components/NoteRow";
import { SwipeActions } from "@/components/Swipe";
import { Card, EmptyState, Field, FloatingBack, LargeTitle, SectionLabel, Separator, SettingsRow } from "@/components/ui";
import { ZoomFrom, ZoomLink } from "@/components/Zoom";
import { choose } from "@/lib/choose";
import { listTime, plural } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { groupNotes } from "@/lib/noteGroups";
import { useMoveNote } from "@/lib/useMoveNote";
import { removeNoteFolder, useNoteFolders, type NoteFolder } from "@/state/noteFolders";
import { binNote, createNote, emptyFolder, newNoteId, pinNote, useDeletedNotes, useNotes } from "@/state/notes";
import { useTheme } from "@/theme/tokens";

const ALL = "all";
const NEW = "new";

export default function Notes() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const notes = useNotes();
  const deleted = useDeletedNotes();
  const folders = useNoteFolders();
  const move = useMoveNote();
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(ALL);
  // The folder may have been deleted since.
  const folder = folders.find((f) => f.id === chosen) ?? null;
  const inside = useMemo(() => (folder ? notes?.filter((n) => n.folderId === folder.id) : notes), [notes, folder]);
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupNotes((inside ?? []).filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)));
  }, [inside, query]);

  // Picked ahead of time, so the New note button knows the page it grows into.
  const [nextId, setNextId] = useState(newNoteId);
  async function start(open: () => void) {
    await createNote(null, { id: nextId, title: "", folderId: folder?.id });
    open();
    setNextId(newNoteId());
  }

  const newFolder = () => router.push("/notes/folder");
  function removeFolder(f: NoteFolder) {
    Alert.alert(`Delete ${f.name}?`, "Its notes are kept, out of any folder.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete folder", style: "destructive", onPress: () => void emptyFolder(f.id).then(() => removeNoteFolder(f.id)) },
    ]);
  }
  const more = () =>
    choose(folder?.name, [
      { label: "New folder", run: newFolder },
      ...(folder
        ? [
            { label: "Rename this folder", run: () => router.push({ pathname: "/notes/folder", params: { id: folder.id } }) },
            { label: "Delete this folder", destructive: true, run: () => removeFolder(folder) },
          ]
        : []),
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 110, gap: 16 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={{ paddingHorizontal: 4 }}>
          <LargeTitle>Notes</LargeTitle>
          {inside?.length ? <Text style={{ fontSize: 15, color: t.muted }}>{plural(inside.length, "note")}</Text> : null}
        </View>
        {notes?.length ? <Field value={query} onChangeText={setQuery} placeholder="Search your notes" background={t.card} leading={<Icon name="search" size={16} color={t.subtle} />} /> : null}
        {folders.length ? <Chips label="Folder" options={[{ value: ALL, label: "All" }, ...folders.map((f) => ({ value: f.id, label: f.name })), { value: NEW, label: "New folder" }]} value={folder?.id ?? ALL} onChange={(v) => (v === NEW ? newFolder() : setChosen(v))} /> : null}
        {inside && groups.length === 0 ? (
          <EmptyState title={inside.length ? "No notes match" : folder ? "Nothing in here yet" : "No notes yet"} body={inside.length ? "Try another word." : folder ? "Start a note here, or swipe one left in All to move it in." : "Start one during a sermon. Type a reference like John 3:16 and its words go in for you."} />
        ) : null}
        {groups.map((group) => (
          <View key={group.label} style={{ gap: 6 }}>
            <SectionLabel>{group.label}</SectionLabel>
            <Card>
              {group.notes.map((n, i) => (
                <View key={n.id}>
                  {i > 0 ? <Separator /> : null}
                  <SwipeActions
                    background={t.card}
                    // All on one side: swiping right goes back.
                    actions={[
                      { key: "pin", label: n.pinned ? "Unpin" : "Pin", icon: n.pinned ? "unpin" : "pin", bg: "#B04C00", onPress: () => void pinNote(n.id, !n.pinned) },
                      { key: "move", label: "Move", icon: "folder", bg: "#4B5563", onPress: () => move(n.id) },
                      { key: "delete", label: "Delete", icon: "trash", bg: "#C9281E", onPress: () => void binNote(n.id).then(haptic.success) },
                    ]}
                  >
                    <ZoomLink href={`/notes/${n.id}`}>
                      {(open) => (
                        <ZoomFrom background={t.card}>
                          <NoteRow note={n} when={listTime(n.updatedAt)} folder={folder ? undefined : folders.find((f) => f.id === n.folderId)?.name} onPress={open} />
                        </ZoomFrom>
                      )}
                    </ZoomLink>
                  </SwipeActions>
                </View>
              ))}
            </Card>
          </View>
        ))}
        {deleted?.length ? (
          <Card>
            <SettingsRow icon="trash" label="Recently deleted" value={String(deleted.length)} onPress={() => router.push("/notes/bin")} />
          </Card>
        ) : null}
        {notes?.length ? (
          <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted, textAlign: "center", paddingHorizontal: 20 }}>
            {Platform.OS === "ios" ? "Kept on this phone, and in its iCloud backup if you have that on. Signing out removes them." : "Kept on this phone. Signing out removes them."}
          </Text>
        ) : null}
      </ScrollView>
      <FloatingBack background={t.grouped} right={[[{ id: "more", symbol: "ellipsis", icon: "more", label: "Folders", onPress: more }]]} />
      <View style={{ position: "absolute", right: 20, bottom: insets.bottom + 16 }}>
        <ZoomLink href={`/notes/${nextId}`}>
          {(open) => (
            <ZoomFrom radius={29}>
              <PressableScale accessibilityRole="button" accessibilityLabel="New note" feedback="tick" onPress={() => void start(open)} scaleTo={0.9}>
                <GlassSurface interactive tintColor={t.accent} style={[{ width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center" }, liquidGlass ? null : { backgroundColor: t.accent, borderWidth: 0 }, t.shadow]}>
                  <Icon name="compose" size={26} color={t.onAccent} strokeWidth={2} />
                </GlassSurface>
              </PressableScale>
            </ZoomFrom>
          )}
        </ZoomLink>
      </View>
    </View>
  );
}
