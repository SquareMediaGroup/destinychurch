// Recently deleted notes: kept 30 days (lib/noteGroups.ts), then gone for good.

import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NoteRow } from "@/components/NoteRow";
import { Card, CardButton, EmptyState, FloatingBack, LargeTitle, Lead, Separator } from "@/components/ui";
import { choose } from "@/lib/choose";
import { plural } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { BIN_DAYS, daysLeft } from "@/lib/noteGroups";
import { deleteNotes, restoreNote, useDeletedNotes, type SermonNote } from "@/state/notes";
import { useTheme } from "@/theme/tokens";

export default function RecentlyDeleted() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const notes = useDeletedNotes();

  function forGood(ids: string[]) {
    Alert.alert(ids.length === 1 ? "Delete this note for good?" : `Delete ${plural(ids.length, "note")} for good?`, "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void deleteNotes(ids) },
    ]);
  }
  const ask = (n: SermonNote) =>
    choose(n.title || "New note", [
      { label: "Recover", run: () => void restoreNote(n.id).then(haptic.success) },
      { label: "Delete for good", destructive: true, run: () => forGood([n.id]) },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <View style={{ paddingHorizontal: 4, gap: 6 }}>
          <LargeTitle>Recently deleted</LargeTitle>
          <Lead>{`Notes stay here for ${BIN_DAYS} days. Tap one to get it back.`}</Lead>
        </View>
        {notes?.length === 0 ? <EmptyState title="Nothing here" /> : null}
        {notes?.length ? (
          <>
            <Card>
              {notes.map((n, i) => (
                <View key={n.id}>
                  {i > 0 ? <Separator /> : null}
                  <NoteRow note={n} when={`${plural(daysLeft(n.deletedAt!), "day")} left`} onPress={() => ask(n)} />
                </View>
              ))}
            </Card>
            <Card>
              <CardButton label="Delete all for good" onPress={() => forGood(notes.map((n) => n.id))} />
            </Card>
          </>
        ) : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
