// Free up storage: how much Destiny One keeps on this phone, and a button to
// clear the photos, voice messages and files it has downloaded. They load
// again from the chat when they're next opened. See src/lib/storage.ts.
// Downloaded podcast episodes are listed too, to remove one by one or all at once.

import { Fragment, useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Card, CardButton, FloatingBack, LargeTitle, SectionLabel, Separator } from "@/components/ui";
import { formatBytes, plural } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { downloadedEpisodes, removeEpisode, useDownloads, type DownloadedEpisode } from "@/lib/podcastDownloads";
import { useLibrary } from "@/lib/queries";
import { clearMedia, storageUse, type StorageUse } from "@/lib/storage";
import { dataSettings } from "@/state/dataSettings";
import { ORANGE, useTheme } from "@/theme/tokens";

const PODCAST = "#3E7BFA";
const RED = "#D93A2B";

export default function FreeUpStorage() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [use, setUse] = useState<StorageUse | null>(null);
  const [clearing, setClearing] = useState(false);

  const refresh = useCallback(() => {
    storageUse().then(setUse, () => setUse({ mediaBytes: 0, messagesBytes: 0, freeBytes: null }));
  }, []);
  useFocusEffect(refresh);

  const downloads = useDownloads();
  const library = useLibrary().data;
  // `downloads` changes whenever an episode is added or removed: read the files again.
  const episodes = useMemo(() => (downloads.size ? downloadedEpisodes() : []), [downloads]);
  const podcastBytes = episodes.reduce((sum, e) => sum + e.bytes, 0);
  const nameOf = (e: DownloadedEpisode) => e.title ?? library?.episodes.find((x) => x.id === e.id)?.title ?? "Podcast episode";

  function confirmRemove(chosen: DownloadedEpisode[], title: string) {
    Alert.alert(title, `This frees ${formatBytes(chosen.reduce((sum, e) => sum + e.bytes, 0))}. You can still listen online.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          for (const e of chosen) removeEpisode(e.id);
          haptic.success();
          refresh();
        },
      },
    ]);
  }

  function confirmClear() {
    Alert.alert("Clear downloaded media?", "Photos, voice messages and files stay in your chats. They download again when you next open them.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: () => void clear() },
    ]);
  }

  async function clear() {
    setClearing(true);
    try {
      const freed = clearMedia();
      dataSettings.forgetDownloaded();
      haptic.success();
      refresh();
      Alert.alert("Storage cleared", freed > 0 ? `${formatBytes(freed)} freed.` : "There was nothing to clear.");
    } catch {
      Alert.alert("Couldn't clear everything", "Some files were in use. Try again in a moment.");
      refresh();
    } finally {
      setClearing(false);
    }
  }

  const total = use ? use.mediaBytes + use.messagesBytes + podcastBytes : 0;
  const mediaShare = use && total > 0 ? use.mediaBytes / total : 0;
  const podcastShare = total > 0 ? podcastBytes / total : 0;

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: 48, gap: 22 }}>
        <LargeTitle style={{ paddingHorizontal: 4 }}>Free up storage</LargeTitle>

        <Card style={{ padding: 16, gap: 12 }}>
          {use ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
                <Text style={{ fontSize: 28, fontWeight: "700", color: t.text }}>{formatBytes(total)}</Text>
                {use.freeBytes ? <Text style={{ fontSize: 15, color: t.muted }}>{formatBytes(use.freeBytes)} free on this phone</Text> : null}
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: t.fill, overflow: "hidden", flexDirection: "row" }}>
                <View style={{ width: `${mediaShare * 100}%`, backgroundColor: ORANGE }} />
                <View style={{ width: `${podcastShare * 100}%`, backgroundColor: PODCAST }} />
                <View style={{ flex: 1, backgroundColor: t.avatar, opacity: total > 0 ? 1 : 0 }} />
              </View>
              <Text style={{ fontSize: 13, color: t.subtle }}>Used by Destiny One</Text>
            </>
          ) : (
            <ActivityIndicator color={t.tint} style={{ paddingVertical: 20 }} />
          )}
        </Card>

        <View style={{ gap: 7 }}>
          <SectionLabel>On this phone</SectionLabel>
          <Card>
            <Row swatch={ORANGE} label="Media and files" value={use ? formatBytes(use.mediaBytes) : ""} />
            <Separator inset={40} />
            <Row swatch={PODCAST} label="Podcast episodes" value={use ? formatBytes(podcastBytes) : ""} />
            <Separator inset={40} />
            <Row swatch={t.avatar} label="Saved messages" value={use ? formatBytes(use.messagesBytes) : ""} />
          </Card>
          <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>
            Saved messages are the most recent in each chat, kept so your chats open without a connection. They take care of themselves.
          </Text>
        </View>

        <CardButton label="Clear downloaded media" busy={clearing} onPress={confirmClear} />

        {episodes.length ? (
          <View style={{ gap: 7 }}>
            <SectionLabel>Downloaded podcast episodes</SectionLabel>
            <Card>
              {episodes.map((e, i) => (
                <Fragment key={e.id}>
                  {i ? <Separator /> : null}
                  <EpisodeRow name={nameOf(e)} size={formatBytes(e.bytes)} onRemove={() => confirmRemove([e], `Remove "${nameOf(e)}"?`)} />
                </Fragment>
              ))}
              {episodes.length > 1 ? (
                <>
                  <Separator />
                  <Pressable
                    onPress={() => confirmRemove(episodes, `Remove all ${plural(episodes.length, "episode")}?`)}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ paddingVertical: 13, paddingHorizontal: 16, backgroundColor: pressed ? t.fill : "transparent" })}
                  >
                    <Text style={{ fontSize: 17, color: RED }}>Remove all episodes</Text>
                  </Pressable>
                </>
              ) : null}
            </Card>
          </View>
        ) : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}

function Row({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 16 }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: swatch }} />
      <Text style={{ flex: 1, fontSize: 17, color: t.text }}>{label}</Text>
      <Text style={{ fontSize: 17, color: t.muted }}>{value}</Text>
    </View>
  );
}

function EpisodeRow({ name, size, onRemove }: { name: string; size: string; onRemove: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 16 }}>
      <View style={{ flex: 1, gap: 2, paddingVertical: 11 }}>
        <Text numberOfLines={2} style={{ fontSize: 17, color: t.text }}>{name}</Text>
        <Text style={{ fontSize: 13, color: t.muted }}>{size}</Text>
      </View>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${name}, ${size}`} style={({ pressed }) => ({ width: 52, minHeight: 52, alignSelf: "stretch", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
        <Icon name="trash" size={20} color={RED} />
      </Pressable>
    </View>
  );
}
