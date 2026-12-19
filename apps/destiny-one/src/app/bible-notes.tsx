// Every note you have in YouVersion, to edit or delete. Highlights show on their
// chapter: YouVersion only lists them a chapter at a time.

import { ActivityIndicator, Alert, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NoteCard } from "@/components/ChapterTools";
import { ErrorState, FloatingBack, LargeTitle, Lead, PrimaryButton, TextButton } from "@/components/ui";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useYouVersion } from "@/lib/youversion";
import { useBibleReading } from "@/state/bible";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function BibleNotes() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const yv = useYouVersion();
  const { version } = useBibleReading();
  const notes = useInfiniteQuery({
    queryKey: ["yv", "allNotes"],
    queryFn: async ({ pageParam }) => api.allBibleNotes(await yv.accessToken(), pageParam || undefined),
    initialPageParam: "",
    getNextPageParam: (last) => last.next ?? undefined,
    enabled: !!yv.tokens,
    retry: 1,
  });
  const all = notes.data?.pages.flatMap((p) => p.notes) ?? [];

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

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 12 }}>
        <LargeTitle>Notes and highlights</LargeTitle>
        <Lead>Open a chapter and tap a verse to highlight it or add a note. Highlights show on their chapter.</Lead>
        {!yv.tokens ? <PrimaryButton label="Connect YouVersion" onPress={() => router.push("/youversion")} /> : null}
        {all.map((n) => (
          <NoteCard
            key={n.id}
            note={n}
            onDelete={(id) => void change((token) => api.deleteBibleNote(token, id))}
            onEdit={(id, text) => change((token) => api.editBibleNote(token, id, text))}
            onOpen={n.passageId ? () => router.push({ pathname: "/passage", params: { id: n.passageId!.split(".").slice(0, 2).join("."), bible: String(version), whole: "1" } }) : undefined}
          />
        ))}
        {yv.tokens && notes.isPending ? <ActivityIndicator color={t.text} /> : null}
        {yv.tokens && notes.data && !all.length ? <Lead>No notes yet.</Lead> : null}
        {notes.isError ? <ErrorState message={errorMessage(notes.error, "Couldn't load your notes.")} onRetry={() => void notes.refetch()} /> : null}
        {notes.hasNextPage ? <TextButton label="Show more" onPress={() => void notes.fetchNextPage()} style={{ alignSelf: "center" }} /> : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
