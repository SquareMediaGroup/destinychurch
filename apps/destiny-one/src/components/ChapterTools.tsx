// The extras on a whole chapter: listen to it, and, with YouVersion connected,
// the bar for the verse you tapped (highlight colours and a note) and your notes.

import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useQuery } from "@tanstack/react-query";
import { D1_HIGHLIGHT_COLORS, passageLabel, type D1BibleAudio, type D1Highlight, type D1Note } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { Card, Field, TextButton } from "@/components/ui";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useYouVersion } from "@/lib/youversion";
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
  };
}

export function ListenButton({ chapterId, bibleId }: { chapterId: string; bibleId: number }) {
  const audio = useQuery<D1BibleAudio>({ queryKey: ["yv", "audio", bibleId, chapterId], queryFn: () => api.bibleAudio(chapterId, bibleId || undefined), retry: false, staleTime: 3_600_000 });
  // Nothing to offer until we know there's a recording.
  return audio.data ? <Player audio={audio.data} /> : null;
}

function Player({ audio }: { audio: D1BibleAudio }) {
  const t = useTheme();
  const player = useAudioPlayer(audio.url);
  const status = useAudioPlayerStatus(player);
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  function toggle() {
    if (status.playing) {
      player.pause();
      return;
    }
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    if (status.didJustFinish) void player.seekTo(0);
    player.play();
  }

  const label = audio.otherVersion ? "Listen (NIV)" : "Listen";
  return (
    <View style={{ gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? "Pause" : label} onPress={toggle} style={({ pressed }) => ({ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: pressed ? t.fill2 : t.fill })}>
        <Icon name={status.playing ? "pause" : "play"} size={15} color={t.text} />
        <Text style={{ fontSize: 15, fontWeight: "600", color: t.text }}>
          {status.playing || status.currentTime > 0 ? `${clock(status.currentTime)} / ${clock(status.duration || 0)}` : label}
        </Text>
      </Pressable>
      {audio.copyright && status.currentTime > 0 ? <Text style={{ fontSize: 11, color: t.muted }}>{audio.copyright}</Text> : null}
    </View>
  );
}

export function VerseBar({ passageId, color, onColor, onNote, onClose }: { passageId: string; color?: string; onColor: (color: string | null) => void; onNote: (text: string) => Promise<boolean>; onClose: () => void }) {
  const t = useTheme();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");

  async function save() {
    if (!text.trim() || !(await onNote(text))) return;
    onClose();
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
          <Field value={text} onChangeText={setText} placeholder="Your private note" multiline autoFocus maxLength={4000} background={t.fill} inputStyle={{ minHeight: 80 }} />
          <TextButton label="Save note" onPress={() => void save()} style={{ alignSelf: "flex-end" }} />
        </View>
      ) : null}
    </Card>
  );
}

export function NoteList({ notes, onDelete }: { notes: D1Note[]; onDelete: (id: string) => void }) {
  const t = useTheme();
  if (!notes.length) return null;
  const confirm = (id: string) =>
    Alert.alert("Delete this note?", "It is removed from your YouVersion account too.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => onDelete(id) },
    ]);
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: "700", color: t.text }}>Your notes</Text>
      {notes.map((n) => (
        <Card key={n.id} style={{ padding: 14, gap: 6 }}>
          {n.passageId ? <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>{passageLabel(n.passageId) ?? n.passageId}</Text> : null}
          <Text selectable style={{ fontSize: 16, lineHeight: 23, color: t.text }}>{n.content}</Text>
          <TextButton label="Delete" onPress={() => confirm(n.id)} style={{ alignSelf: "flex-end" }} />
        </Card>
      ))}
    </View>
  );
}
