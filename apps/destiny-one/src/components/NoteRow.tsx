// One note in a list: its title, when, its first line, and a photo if it has one.

import { Image, Pressable, Text, View } from "react-native";
import { Paths } from "expo-file-system";
import { Icon } from "@/components/Icon";
import { photosIn } from "@/lib/noteHtml";
import type { SermonNote } from "@/state/notes";
import { useTheme } from "@/theme/tokens";

export function NoteRow({ note, when, folder, onPress }: { note: SermonNote; when: string; folder?: string; onPress: () => void }) {
  const t = useTheme();
  const photo = photosIn(note.html ?? "")[0];
  const line = note.body.split("\n").find((l) => l.trim())?.replace(/^(#+|-|\[[ x]\])\s+/, "");
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, backgroundColor: pressed ? t.fill : "transparent" })}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{note.title || "New note"}</Text>
        <Text numberOfLines={1} style={{ fontSize: 15, color: t.muted }}>
          <Text style={{ color: t.text }}>{when}</Text>
          {`  ${line ?? (photo ? "Photo" : "No more text")}`}
        </Text>
        {folder ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Icon name="folder" size={14} color={t.muted} />
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: t.muted }}>{folder}</Text>
          </View>
        ) : null}
      </View>
      {photo ? <Image source={{ uri: `${Paths.document.uri.replace(/\/?$/, "/")}${photo}` }} accessibilityIgnoresInvertColors style={{ width: 44, height: 44, borderRadius: 8 }} /> : null}
    </Pressable>
  );
}
