// The extras on a whole chapter: start listening, and, with YouVersion connected,
// the bar for the verse you tapped (highlight colours and a note) and your notes.

import { useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { D1_HIGHLIGHT_COLORS, passageLabel, type D1Highlight, type D1Note } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { Card, Field, TextButton } from "@/components/ui";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useYouVersion } from "@/lib/youversion";
import { bibleAudio } from "@/state/bibleAudio";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export function useChapterMarks(chapterId: string | null, bibleId: number | undefined) {
  const yv = useYouVersion();
  const enabled = !!yv.tokens && !!chapterId && !!bibleId;
  const highlights = useQuery<D1Highlight[]>({ queryKey: ["yv", "highlights", bibleId, chapterId], queryFn: async () => api.highlights(await yv.accessToken(), bibleId!, chapterId!), enabled, retry: 1 });
  const notes = useQuery<D1Note[]>({ queryKey: ["yv", "notes", bibleId, chapterId], queryFn: async () => api.bibleNotes(await yv.accessToken(), bibleId!, chapterId!), enabled, retry: 1 });

  /** Runs one change as the member, then reads the chapter's marks again. */
  async function change(run: (token: string) => Promise<unknown>): Promise<boolean> {
    try {
      await run(await yv.accessToken());
      await queryClient.invalidateQueries({ queryKey: ["yv"] });
      return true;
    } catch (err) {
      Alert.alert("YouVersion", errorMessage(err));
      return false;
    }
  }

  return {
    connected: !!yv.tokens,
    colors: new Map((highlights.data ?? []).map((h) => [h.passageId, h.color])),
    notes: notes.data ?? [],
    error: highlights.error ?? notes.error,
    highlight: (passageId: string, color: string | null) => change((token) => api.setHighlight(token, bibleId!, passageId, color)),
    addNote: (passageId: string, content: string) => change((token) => api.addBibleNote(token, bibleId!, passageId, content)),
    deleteNote: (noteId: string) => change((token) => api.deleteBibleNote(token, noteId)),
    editNote: (noteId: string, content: string) => change((token) => api.editBibleNote(token, noteId, content)),
  };
}

export function ListenButton({ chapterId, bibleId }: { chapterId: string; bibleId: number }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={() => void bibleAudio.play(chapterId, bibleId)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: pressed ? t.fill2 : t.fill })}>
      <Icon name="play" size={15} color={t.text} />
      <Text style={{ fontSize: 15, fontWeight: "600", color: t.text }}>Listen</Text>
    </Pressable>
  );
}

export function VerseBar({ passageId, color, onColor, onNote, onClose }: { passageId: string; color?: string; onColor: (color: string | null) => void; onNote: (text: string) => Promise<boolean>; onClose: () => void }) {
  const t = useTheme();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");

  // A second tap while the first is saving would add the note twice.
  const saving = useRef(false);
  async function save() {
    if (saving.current || !text.trim()) return;
    saving.current = true;
    const saved = await onNote(text);
    saving.current = false;
    if (saved) onClose();
  }

  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: t.text }}>{passageLabel(passageId) ?? passageId}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10}>
          <Icon name="close" size={14} color={t.muted} strokeWidth={2.6} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {D1_HIGHLIGHT_COLORS.map((c, i) => (
          <Pressable key={c} accessibilityRole="button" accessibilityLabel={`Highlight ${["yellow", "green", "blue", "orange", "pink"][i]}`} accessibilityState={{ selected: color === c }} onPress={() => onColor(color === c ? null : c)} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: `#${c}`, borderWidth: color === c ? 3 : 0, borderColor: t.text }} />
        ))}
        <View style={{ flex: 1 }} />
        <TextButton label="Note" onPress={() => setWriting((w) => !w)} />
      </View>
      {writing ? (
        <View style={{ gap: 8 }}>
          <Field accessibilityLabel="Note" value={text} onChangeText={setText} placeholder="Your private note" multiline autoFocus maxLength={4000} background={t.fill} inputStyle={{ minHeight: 80 }} />
          <TextButton label="Save note" onPress={() => void save()} style={{ alignSelf: "flex-end" }} />
        </View>
      ) : null}
    </Card>
  );
}

export function NoteList({ notes, onDelete, onEdit }: { notes: D1Note[]; onDelete: (id: string) => void; onEdit: (id: string, text: string) => Promise<boolean> }) {
  const t = useTheme();
  if (!notes.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: "700", color: t.text }}>Your notes</Text>
      {notes.map((n) => (
        <NoteCard key={n.id} note={n} onDelete={onDelete} onEdit={onEdit} />
      ))}
    </View>
  );
}

export function NoteCard({ note, onDelete, onEdit, onOpen }: { note: D1Note; onDelete: (id: string) => void; onEdit: (id: string, text: string) => Promise<boolean>; onOpen?: () => void }) {
  const t = useTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const confirm = () =>
    Alert.alert("Delete this note?", "It is removed from your YouVersion account too.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => onDelete(note.id) },
    ]);
  async function save() {
    if (draft?.trim() && (await onEdit(note.id, draft))) setDraft(null);
  }
  return (
    <Card style={{ padding: 14, gap: 6 }}>
      {note.passageId ? (
        <Text onPress={onOpen} style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>{passageLabel(note.passageId) ?? note.passageId}</Text>
      ) : null}
      {draft === null ? (
        <Text selectable style={{ fontSize: 16, lineHeight: 23, color: t.text }}>{note.content}</Text>
      ) : (
        <Field accessibilityLabel="Note" value={draft} onChangeText={setDraft} multiline autoFocus maxLength={4000} background={t.fill} inputStyle={{ minHeight: 80 }} />
      )}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 20 }}>
        {draft === null ? (
          <>
            <TextButton label="Edit" onPress={() => setDraft(note.content)} />
            <TextButton label="Delete" onPress={confirm} />
          </>
        ) : (
          <>
            <TextButton label="Cancel" onPress={() => setDraft(null)} />
            <TextButton label="Save" onPress={() => void save()} />
          </>
        )}
      </View>
    </Card>
  );
}
