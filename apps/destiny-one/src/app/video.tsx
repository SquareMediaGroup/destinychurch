// Video player: tap a video in a chat. Full screen on black with the system's
// own controls. Videos are deleted 28 days after they are sent, so Keep saves a
// copy to Photos (iOS) or opens the share sheet to save it (Android) before then.
//
// The video streams from its signed link, which is short-lived: one that has
// expired is swapped for a fresh one before it plays.
//
// Params: groupId, messageId.

import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StatusBar, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signedUrlNeedsRefresh } from "@destiny/shared";
import { withChatLock } from "@/components/ChatLockGate";
import { Icon } from "@/components/Icon";
import { expiresIn, formatBytes } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { SaveRefusedError, downloadAttachment, isVideo, savePhoto, shareFile } from "@/lib/media";
import { useGroupMedia, useMessages } from "@/lib/queries";
import { releaseSound, takeSound } from "@/lib/sound";
import { refreshAttachmentUrls } from "@/lib/useConversation";
import { errorMessage } from "@/state/session";

const BAR_BUTTON = { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" } as const;

export default withChatLock(VideoScreen, { edgeToEdge: true });

function VideoScreen() {
  const { groupId, messageId } = useLocalSearchParams<{ groupId: string; messageId: string }>();
  const insets = useSafeAreaInsets();
  // From the chat, or an older one loaded in Group info → Photos and files.
  const inChat = useMessages(groupId).data?.messages.find((m) => m.id === Number(messageId));
  const inMedia = useGroupMedia(groupId, { fetch: false }).data?.messages.find((m) => m.id === Number(messageId));
  const message = inChat ?? inMedia;
  const video = message && isVideo(message) && !message.attachment.expired ? message : null;
  const [busy, setBusy] = useState<"keep" | "share" | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // An expired link is swapped for a fresh one, and the player picks up the new url.
  const url = video?.attachment.url ?? null;
  useEffect(() => {
    if (video && (!url || signedUrlNeedsRefresh(url))) void refreshAttachmentUrls(groupId, [video]);
  }, [groupId, video, url]);

  const player = useVideoPlayer(url && !signedUrlNeedsRefresh(url) ? url : null, (p) => {
    p.play();
  });
  useEffect(() => {
    void takeSound(player, () => player.pause());
    return () => releaseSound(player);
  }, [player]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  async function act(kind: "keep" | "share") {
    if (!video?.attachment.url || busy) return;
    setBusy(kind);
    try {
      const file = await downloadAttachment(video.attachment.url, video.attachment.id, video.attachment.mimeType);
      if (kind === "share") await shareFile(file, video.attachment.mimeType);
      else if ((await savePhoto(file, video.attachment.mimeType)) === "saved") {
        haptic.success();
        setToast("Kept in Photos");
      }
    } catch (err) {
      haptic.error();
      setToast(err instanceof SaveRefusedError ? err.message : errorMessage(err, kind === "keep" ? "Couldn't keep the video." : "Couldn't share the video."));
    } finally {
      setBusy(null);
    }
  }

  if (!video) {
    return (
      <View style={{ flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center", gap: 16 }}>
        <Text style={{ color: "#FFF", fontSize: 17 }}>This video isn&apos;t available.</Text>
        <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={10}>
          <Text style={{ color: "#FFF", fontSize: 17, fontWeight: "600" }}>Close</Text>
        </Pressable>
      </View>
    );
  }

  const left = expiresIn(video.attachment.expiresAt);
  const size = video.attachment.sizeBytes != null ? `, ${formatBytes(video.attachment.sizeBytes)}` : "";
  return (
    <View style={{ flex: 1, backgroundColor: "#000", paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar barStyle="light-content" />
      {/* Its own bar, above the video rather than on it, so nothing covers the picture or the system's controls. */}
      <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" style={BAR_BUTTON}>
          <Icon name="close" size={18} color="#FFFFFF" strokeWidth={2.2} />
        </Pressable>
        <Text numberOfLines={1} style={{ flex: 1, textAlign: "center", color: "#FFF", fontSize: 13, fontWeight: "600" }}>
          {left ?? ""}
        </Text>
        <Pressable onPress={() => void act("share")} disabled={busy !== null} accessibilityRole="button" accessibilityLabel="Share this video" style={[BAR_BUTTON, { opacity: busy ? 0.6 : 1 }]}>
          {busy === "share" ? <ActivityIndicator color="#FFF" /> : <Icon name="share" size={18} color="#FFFFFF" strokeWidth={2} />}
        </Pressable>
        <Pressable
          onPress={() => void act("keep")}
          disabled={busy !== null}
          accessibilityRole="button"
          accessibilityLabel={`Keep this video${size}`}
          style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", gap: 6, opacity: busy ? 0.6 : 1 }}
        >
          {busy === "keep" ? <ActivityIndicator color="#000" /> : <Icon name="download" size={16} color="#000" strokeWidth={2} />}
          <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 16, fontWeight: "600", color: "#000" }}>Keep</Text>
        </Pressable>
      </View>
      {url && !signedUrlNeedsRefresh(url) ? (
        <VideoView player={player} nativeControls contentFit="contain" fullscreenOptions={{ enable: true }} style={{ flex: 1 }} />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color="#FFF" />
        </View>
      )}

      {toast ? (
        <View style={{ position: "absolute", left: 24, right: 24, bottom: insets.bottom + 20, padding: 12, borderRadius: 14, backgroundColor: "rgba(40,40,44,0.95)" }}>
          <Text style={{ color: "#FFF", fontSize: 15, textAlign: "center" }}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}
