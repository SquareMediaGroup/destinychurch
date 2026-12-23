// Group info → Photos and files. Everything shared in this chat that you can
// see (since you joined, not deleted, not from anyone you've blocked), newest
// first. Photos as a square grid that opens the viewer; files as a list: voice
// messages play in place, videos open in the player, the rest open in the
// browser. Scrolling to the end loads older ones.

import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withChatLock } from "@/components/ChatLockGate";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { VoiceNote } from "@/components/VoiceNote";
import { EmptyState, ErrorState, FloatingBack, LargeTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { dayLabel, fileMeta } from "@/lib/format";
import { isPhoto, isVideo } from "@/lib/media";
import { keys, useGroupMedia, type LocalMessage, type MessagesData } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import { refreshAttachmentUrls } from "@/lib/useConversation";
import { noteLoaded, useAutoDownload } from "@/state/dataSettings";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";

type Tab = "photos" | "files";
const GAP = 2;

/**
 * Three across on a phone. On a wide screen (the open iPhone Duo), an even
 * count so a partly folded display splits the grid cleanly at the fold
 * (Apple HIG, "Designing for iPhone Duo"), with cells staying phone-sized.
 */
function columnsFor(width: number): number {
  if (width < 500) return 3;
  return width < 900 ? 6 : 8;
}

export default withChatLock(GroupMedia);

function GroupMedia() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGroupMedia(id);
  const [tab, setTab] = useState<Tab>("photos");
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Newest first on this screen.
  const all = useMemo(() => [...(query.data?.messages ?? [])].reverse(), [query.data]);
  const photos = useMemo(() => all.filter(isPhoto), [all]);
  const files = useMemo(() => all.filter((m) => m.attachment && !m.attachment.mimeType.startsWith("image/")), [all]);
  const nextBefore = query.data?.nextBefore ?? null;

  async function loadOlder() {
    if (!nextBefore || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await api.groupMedia(id, { before: nextBefore, limit: 60 });
      queryClient.setQueryData<MessagesData>(keys.media(id), (old) => ({
        messages: [...page.messages, ...(old?.messages ?? []).filter((m) => !page.messages.some((p) => p.id === m.id))],
        nextBefore: page.nextBefore,
      }));
    } catch {
      // Scrolling to the end again retries.
    } finally {
      setLoadingOlder(false);
    }
  }

  async function openFile(m: LocalMessage) {
    if (!m.attachment) return;
    if (isVideo(m)) {
      if (m.attachment.expired) Alert.alert("That video has expired.");
      else router.push({ pathname: "/video", params: { groupId: id, messageId: String(m.id) } });
      return;
    }
    if (Platform.OS === "ios") {
      router.push({ pathname: "/document", params: { groupId: id, messageId: String(m.id) } });
      return;
    }
    // Links in the cache may have expired: always ask for a fresh one before opening.
    const fresh = (await refreshAttachmentUrls(id, [{ ...m, attachment: { ...m.attachment, url: null } }])).get(m.attachment.id);
    const url = fresh ?? m.attachment.url;
    if (url) void WebBrowser.openBrowserAsync(url);
  }

  // The root stack pads the sides by the safe area (the side status bar on iPhone Duo).
  const gridWidth = width - insets.left - insets.right - 32;
  const columns = columnsFor(gridWidth);
  const cell = Math.floor((gridWidth - GAP * (columns - 1)) / columns);
  const footer = loadingOlder ? <ActivityIndicator color={ORANGE} style={{ paddingVertical: 16 }} /> : undefined;

  const header = (
    <View style={{ paddingTop: insets.top + 56, paddingBottom: 14, gap: 14 }}>
      <LargeTitle style={{ paddingHorizontal: 4 }}>Photos and files</LargeTitle>
      <Segmented
        accessibilityLabel="Show"
        options={[`Photos${photos.length ? ` (${photos.length})` : ""}`, `Files${files.length ? ` (${files.length})` : ""}`]}
        index={tab === "photos" ? 0 : 1}
        onChange={(i) => setTab(i === 0 ? "photos" : "files")}
      />
    </View>
  );

  if (!query.data) {
    return (
      <View style={{ flex: 1, backgroundColor: t.grouped, paddingHorizontal: 16 }}>
        {header}
        {query.error ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /> : <ActivityIndicator color={ORANGE} style={{ marginTop: 40 }} />}
        <FloatingBack background={t.grouped} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      {tab === "photos" ? (
        <FlatList
          // numColumns can't change on a mounted list, so a new count is a new list.
          key={`photos-${columns}`}
          data={photos}
          numColumns={columns}
          keyExtractor={(m) => String(m.id)}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          ListEmptyComponent={<EmptyState title="No photos yet" body="Photos sent in this chat show up here." />}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}
          columnWrapperStyle={{ gap: GAP }}
          ItemSeparatorComponent={() => <View style={{ height: GAP }} />}
          onEndReached={() => void loadOlder()}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push({ pathname: "/viewer", params: { groupId: id, messageId: String(item.id) } })}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Photo from ${item.mine ? "you" : item.sender?.displayName ?? "a former member"}, ${dayLabel(item.createdAt)}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <GridPhoto item={item} size={cell} />
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          key="files"
          data={files}
          keyExtractor={(m) => String(m.id)}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
          ListEmptyComponent={<EmptyState title="No files yet" body="Documents sent in this chat show up here." />}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          onEndReached={() => void loadOlder()}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => <FileRow item={item} onOpen={() => void openFile(item)} />}
        />
      )}
      <FloatingBack background={t.grouped} />
    </View>
  );
}

/** A row in Files. A voice message plays here, as it does in the chat; anything else opens on tap. */
function FileRow({ item, onOpen }: { item: LocalMessage; onOpen: () => void }) {
  const t = useTheme();
  const a = item.attachment;
  if (!a) return null;
  const from = [item.mine ? "You" : item.sender?.displayName ?? "Former member", dayLabel(item.createdAt)];

  if (a.mimeType.startsWith("audio/")) {
    return (
      <View style={{ gap: 8, padding: 12, borderRadius: 16, backgroundColor: t.card }}>
        <Text numberOfLines={1} style={{ fontSize: 13, color: t.muted }}>
          {[...from, fileMeta(a.mimeType, a.sizeBytes)].join(" · ")}
        </Text>
        <VoiceNote
          url={a.url}
          durationMs={a.durationMs ?? null}
          color={t.text}
          track={t.fill2}
          fill={t.fill2}
          attachment={a}
          mine={item.mine}
          freshUrl={async () => (await refreshAttachmentUrls(item.groupId, [item])).get(a.id) ?? null}
        />
      </View>
    );
  }

  const video = a.mimeType.startsWith("video/");
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: pressed ? t.fill : t.card })}
    >
      <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: t.avatar, alignItems: "center", justifyContent: "center" }}>
        <Icon name={video ? "play" : "doc"} size={19} color="#FFFFFF" strokeWidth={1.9} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "600", color: t.text }}>
          {a.mimeType === "application/pdf" ? "PDF document" : video ? "Video" : "File"}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 13, color: t.muted }}>
          {[...from, fileMeta(a.mimeType, a.sizeBytes)].join(" · ")}
        </Text>
      </View>
      <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} />
    </Pressable>
  );
}

/** A grid cell: the photo, or a download mark when Storage and data says it doesn't load by itself (tapping opens it in the viewer, which loads it). */
function GridPhoto({ item, size }: { item: LocalMessage; size: number }) {
  const t = useTheme();
  const a = item.attachment;
  const auto = useAutoDownload("photos", a?.id, item.mine);
  if (!a?.url || !auto) {
    return (
      <View style={{ width: size, height: size, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}>
        {a?.url ? <Icon name="download" size={20} color={t.muted} strokeWidth={2.2} /> : null}
      </View>
    );
  }
  return <Image accessibilityIgnoresInvertColors source={{ uri: a.url }} style={{ width: size, height: size, backgroundColor: t.fill }} resizeMode="cover" onLoad={() => noteLoaded(a, item.mine)} />;
}
